import { randomUUID } from "node:crypto";
import {
  beforeAll,
  afterAll,
  afterEach,
  expect,
  describe,
  it,
} from "vitest";
import mongoose from "mongoose";
import { setupAuthIndexes } from "../../database/auth-indexes.js";

const fixtures = [];

function document(collection, fields) {
  const _id = new mongoose.Types.ObjectId();
  fixtures.push({ collection, _id });
  return { _id, ...fields };
}

beforeAll(async () => {
  if (
    process.env.NODE_ENV !== "test" ||
    process.env.MONGODB_URI !==
    "mongodb://mongo:27017/echosystem_test"
  ) {
    throw new Error("Auth index tests require the isolated test database.");
  }

  await mongoose.connect(process.env.MONGODB_URI);
  await setupAuthIndexes(mongoose.connection.db);
});

afterEach(async () => {
  expect(mongoose.connection.name).toBe("echosystem_test");

  for (const { collection, _id } of fixtures) {
    await mongoose.connection.db.collection(collection).deleteOne({ _id });
  }

  fixtures.length = 0;
});

afterAll(async () => {
  await mongoose.disconnect();
});
describe("Authentication indexes", () => {
  describe("Users", () => {
    it("rejects duplicate authentication emails", async () => {
      const users = mongoose.connection.db.collection("user");
      const email = `index-${randomUUID()}@example.com`;

      await users.insertOne(document("user", { email }));

      await expect(
        users.insertOne(document("user", { email }))
      ).rejects.toMatchObject({ code: 11000 });
    });
  });
  describe("Sessions", () => {
    it("rejects duplicate session tokens", async () => {
      const sessions = mongoose.connection.db.collection("session");
      const token = `test-${randomUUID()}`;

      await sessions.insertOne(document("session", {
        token,
        userId: new mongoose.Types.ObjectId(),
      }));

      await expect(
        sessions.insertOne(document("session", {
          token,
          userId: new mongoose.Types.ObjectId(),
        }))
      ).rejects.toMatchObject({ code: 11000 });
    });


    it("allows multiple sessions for the same user", async () => {
      const sessions = mongoose.connection.db.collection("session");
      const userId = new mongoose.Types.ObjectId();

      await sessions.insertMany([
        document("session", { userId, token: randomUUID() }),
        document("session", { userId, token: randomUUID() }),
      ]);

      expect(await sessions.countDocuments({ userId })).toBe(2);
    });
  });
  describe("Accounts", () => {
    it("allows different providers to link to the same user", async () => {
      const accounts = mongoose.connection.db.collection("account");
      const userId = new mongoose.Types.ObjectId();

      await accounts.insertMany([
        document("account", {
          userId,
          providerId: "credential",
          accountId: userId.toHexString(),
        }),
        document("account", {
          userId,
          providerId: "google",
          accountId: randomUUID(),
        }),
      ]);

      expect(await accounts.countDocuments({ userId })).toBe(2);
    });
  });
  describe("Repeatable setup", () => {
    it("index setup is repeatable and preserves documents", async () => {
      const db = mongoose.connection.db;
      const input = document("user", {
        email: `repeat-${randomUUID()}@example.com`,
      });

      await db.collection("user").insertOne(input);

      await setupAuthIndexes(db);
      await setupAuthIndexes(db);

      expect(await db.collection("user").findOne({ _id: input._id }))
        .toEqual(input);

      const expectations = {
        user: ["unique_auth_email"],
        session: ["unique_session_token", "sessions_by_user"],
        account: ["accounts_by_user", "account_provider_identity"],
        verification: ["verification_by_identifier"],
      };

      for (const [collection, names] of Object.entries(expectations)) {
        const indexes = await db.collection(collection).indexes();

        for (const name of names) {
          expect(indexes.some((index) => index.name === name)).toBe(true);
        }
      }
    });
  });
});