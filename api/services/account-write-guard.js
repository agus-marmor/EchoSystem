import mongoose from "mongoose";

export class AccountUnavailableError extends Error { }

export async function guardAccountWrite(userId, session, db = mongoose.connection.db) {
    if (!mongoose.isObjectIdOrHexString(userId)) {
        throw new AccountUnavailableError();
    }

    // A real write to the same user document makes this transaction conflict with deletion.
    const result = await db.collection("user").updateOne(
        { _id: new mongoose.Types.ObjectId(userId) },
        { $inc: { accountWriteVersion: 1 } },
        { session }
    );

    if (result.matchedCount === 0) {
        throw new AccountUnavailableError();
    }
}