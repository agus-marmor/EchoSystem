import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import Profile from "../models/profile.js";

function usernameFromEmail(email) {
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

    const existing = await Profile.findOne({ userId });
    if (existing) {
        return existing;
    }

    const base = usernameFromEmail(user.email);
    const displayName =
    (typeof user.name === "string" ? user.name.trim() : "")
        .slice(0, 80) || base;

    for(let attempt = 0; attempt < 5; attempt++) {
        const username = attempt === 0
        ? base
        : `${base.slice(0, 21)}_${randomBytes(4).toString("hex")}`;

        try {
            return await Profile.create({
                userId,
                username,
                displayName,
            });
        } catch (error) {
            if (error.code !== 11000) {
                throw error;
            }
            const profile = await Profile.findOne({ userId });
            if (profile) {
                return profile;
            }

            const usernameConflict =
                error.keyPattern?.username ||
                error.keyValue?.username !== undefined;

            if (!usernameConflict) {
                throw error;
            }
        }

    }

    throw new Error("Unable to allocate a unique profile username");
}