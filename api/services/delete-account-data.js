import mongoose from "mongoose";

// Internal database cleanup. Callers are responsible for authenticating and confirming deletion.
export async function deleteAccountData(userId, { confirmationHash } = {}) {
  if (!mongoose.isObjectIdOrHexString(userId)) {
    throw new TypeError("Expected an authentication user ObjectId");
  }

  const id = new mongoose.Types.ObjectId(userId);
  const db = mongoose.connection.db;
  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(async () => {
      const options = { session };
      // Delete the same document guarded writers update, so concurrent writes can conflict and retry.
      const userFilter = { _id: id };
      if (confirmationHash !== undefined) {
        userFilter.emailVerified = true;
        userFilter["deletionConfirmation.tokenHash"] = confirmationHash;
        userFilter["deletionConfirmation.expiresAt"] = { $gt: new Date() };
        userFilter.$expr = { $eq: ["$email", "$deletionConfirmation.email"] };
      }
      const user = await db.collection("user").deleteOne(userFilter, options);

      if (user.deletedCount === 0) {
        return false;
      }

      const profile = await db.collection("profiles").findOne(
        { userId: id },
        { session, projection: { _id: 1 } }
      );

      if (profile) {
        const profileId = profile._id;
        // Preserve reviews and other users' interactions while removing the author link.
        await db.collection("reviews").updateMany(
          { profileId },
          { $set: { profileId: null } },
          options
        );
        await db.collection("reviewLikes").deleteMany({ profileId }, options);
        await db.collection("reviewComments").deleteMany({ profileId }, options);
        await db.collection("friendships").deleteMany(
          { $or: [{ requesterId: profileId }, { recipientId: profileId }] },
          options
        );
        await db.collection("profiles").deleteOne({ _id: profileId }, options);
      }

      await db.collection("session").deleteMany({ userId: id }, options);
      await db.collection("account").deleteMany({ userId: id }, options);

      return true;
    });
  } finally {
    await session.endSession();
  }
}
