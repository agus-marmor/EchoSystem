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
};

export async function setupAuthIndexes(db) {
  for (const [collectionName, indexes] of Object.entries(authIndexes)) {
    await db.collection(collectionName).createIndexes(indexes);

    console.log(`Authentication indexes ready: ${collectionName}`);
  }
}