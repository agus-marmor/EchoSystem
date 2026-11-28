import { isDeepStrictEqual } from "node:util";

// Better Auth uses the native driver, so its indexes are provisioned separately from Mongoose models.
const authIndexes = {
  user: [
    {
      key: { email: 1 },
      name: "unique_auth_email",
      unique: true,
    },
  ],
  session: [
    {
      key: { token: 1 },
      name: "unique_session_token",
      unique: true,
    },
    {
      key: { userId: 1 },
      name: "sessions_by_user",
    },
  ],
  account: [
    {
      key: { userId: 1 },
      name: "accounts_by_user",
    },
    {
      key: { providerId: 1, accountId: 1 },
      name: "account_provider_identity",
    },
  ],
  verification: [
    {
      key: { identifier: 1 },
      name: "verification_by_identifier",
    },
  ],
  deviceCode: [
    { key: { deviceCode: 1 }, name: "unique_device_code", unique: true },
    { key: { userCode: 1 }, name: "unique_device_user_code", unique: true },
    { key: { expiresAt: 1 }, name: "expire_device_codes", expireAfterSeconds: 0 },
  ],
};

export async function setupAuthIndexes(db) {
  for (const [collectionName, indexes] of Object.entries(authIndexes)) {
    const collection = db.collection(collectionName);
    for (const index of indexes) {
      try {
        await collection.createIndexes([index]);
      } catch (error) {
        if (![85, 86].includes(error.code)) throw error;
        // The adapter can create equivalent indexes before setup, using its own names.
        // Compare semantics as well as ordered keys so partial or sparse indexes
        // cannot silently replace the full uniqueness guarantees we require.
        const existing = await collection.indexes();
        const equivalent = existing.some((candidate) =>
          isDeepStrictEqual(Object.entries(candidate.key), Object.entries(index.key)) &&
          Boolean(candidate.unique) === Boolean(index.unique) &&
          !candidate.sparse &&
          !candidate.partialFilterExpression &&
          !candidate.collation &&
          candidate.expireAfterSeconds === index.expireAfterSeconds
        );
        if (!equivalent) throw error;
      }
    }

    console.log(`Authentication indexes ready: ${collectionName}`);
  }
}
