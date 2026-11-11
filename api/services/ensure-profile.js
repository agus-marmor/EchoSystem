import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import Profile from "../models/profile.js";
import { guardAccountWrite } from "./account-write-guard.js";
function usernameFromEmail(email) {
    // Keep generated usernames within the same character and length limits as profile edits.
    const prefix = typeof email == "string"
    ? email.split('@')[0]
    : "";

    const normalized = prefix
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "_")
    .slice(0, 30);

    return normalized.length >= 3 ? normalized : "listener";
}

export async function ensureProfile(user) {
  const userId = new mongoose.Types.ObjectId(user.id);
  const base = usernameFromEmail(user.email);
  const displayName =
    (typeof user.name === "string" ? user.name.trim() : "")
      .slice(0, 80) || base;

  const session = await mongoose.startSession();

  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      const username = attempt === 0
        ? base
        : `${base.slice(0, 21)}_${randomBytes(4).toString("hex")}`;

      try {
        return await session.withTransaction(async () => {
          // Check the account and read or create its profile in one transaction.
          await guardAccountWrite(userId, session);

          const existing = await Profile.findOne({ userId }).session(session);
          if (existing) {
            return existing;
          }

          const [profile] = await Profile.create(
            [{ userId, username, displayName }],
            { session }
          );

          return profile;
        });
      } catch (error) {
        // A duplicate username aborts the transaction. Retry with a new candidate.
        const usernameConflict = error.code === 11000 && (
          error.keyPattern?.username ||
          error.keyValue?.username !== undefined
        );

        if (!usernameConflict) {
          throw error;
        }
      }
    }

    throw new Error("Unable to allocate a unique profile username");
  } finally {
    await session.endSession();
  }
}