import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import app from "../../app.js";
import { authMongoClient } from "../../auth.js";
import { setupAuthIndexes } from "../../database/auth-indexes.js";
import Profile from "../../models/profile.js";
import { loginTestUser, registerTestUser, verifyTestUser } from "../helpers/auth.js";
import { waitForEmail } from "../helpers/mailpit.js";

const base = "/api/me/account-deletion";
const db = authMongoClient.db();
const users = db.collection("user");

beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  expect(mongoose.connection.name).toBe("echosystem_test");
  await authMongoClient.connect();
  await setupAuthIndexes(db);
  await Profile.createIndexes();
});

beforeEach(() => vi.stubEnv("ENABLE_ACCOUNT_DELETION", "true"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

afterAll(async () => {
  await mongoose.disconnect();
  await authMongoClient.close();
});

async function signedInUser() {
  const account = await registerTestUser(app);
  await verifyTestUser(app, account.email);
  const { cookie } = await loginTestUser(app, account);
  return { ...account, cookie, id: new mongoose.Types.ObjectId(account.user.id) };
}

function post(action, user, body = {}) {
  const call = request(app).post(`${base}/${action}`).set("Origin", process.env.WEB_ORIGIN);
  if (user) call.set("Cookie", user.cookie);
  return call.send(body);
}

async function requestToken(user) {
  expect((await post("request", user)).status).toBe(202);
  const email = await waitForEmail(user.email, { subject: "Confirm account deletion" });
  const url = new URL(email.Text.match(/https?:\/\/[^\s]+/)[0]);
  expect(url.pathname).toBe("/confirm-account-deletion");
  expect(url.search).toBe("");
  const token = new URLSearchParams(url.hash.slice(1)).get("token");
  expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  return token;
}

it("requires the feature flag, authentication, and a recent session", async () => {
  vi.stubEnv("ENABLE_ACCOUNT_DELETION", "false");
  expect((await post("request")).status).toBe(404);
  vi.stubEnv("ENABLE_ACCOUNT_DELETION", "true");
  expect((await post("request")).status).toBe(401);

  const owner = await signedInUser();
  await db.collection("session").updateMany(
    { userId: owner.id },
    { $set: { createdAt: new Date(Date.now() - 16 * 60 * 1000) } }
  );
  expect((await post("request", owner)).status).toBe(403);
});

it("requires explicit confirmation from the matching account and revokes its session", async () => {
  const owner = await signedInUser();
  const other = await signedInUser();
  const token = await requestToken(owner);
  const repeated = await post("request", owner);
  expect(repeated.status).toBe(429);
  expect(repeated.headers["retry-after"]).toBe("60");
  const stored = await users.findOne({ _id: owner.id });
  expect(stored.deletionConfirmation.tokenHash).toMatch(/^[a-f0-9]{64}$/);
  expect(stored.deletionConfirmation.tokenHash).not.toBe(token);
  expect((await post("confirm", owner, { token })).status).toBe(400);
  expect((await post("confirm", other, { token, confirm: true })).status).toBe(400);

  const deleted = await post("confirm", owner, { token, confirm: true });
  expect(deleted.status).toBe(204);
  expect(deleted.headers["set-cookie"]?.[0]).toMatch(/session_token=;/);
  expect(await users.findOne({ _id: owner.id })).toBeNull();
  expect(await users.findOne({ _id: other.id })).not.toBeNull();
  expect((await request(app).get("/api/me").set("Cookie", owner.cookie)).status).toBe(401);
});

it("rejects an expired confirmation without deleting the account", async () => {
  const owner = await signedInUser();
  const token = await requestToken(owner);
  await users.updateOne(
    { _id: owner.id },
    { $set: { "deletionConfirmation.expiresAt": new Date(0) } }
  );
  expect((await post("confirm", owner, { token, confirm: true })).status).toBe(400);
  expect(await users.findOne({ _id: owner.id })).not.toBeNull();
});

it("keeps the same confirmation usable after the cleanup transaction rolls back", async () => {
  const owner = await signedInUser();
  const token = await requestToken(owner);
  const database = mongoose.connection.db;
  const getCollection = database.collection.bind(database);
  const accounts = getCollection("account");
  vi.spyOn(accounts, "deleteMany").mockRejectedValueOnce(new Error("Test cleanup failure"));
  const spy = vi.spyOn(database, "collection").mockImplementation(
    (name, options) => name === "account" ? accounts : getCollection(name, options)
  );

  try {
    expect((await post("confirm", owner, { token, confirm: true })).status).toBe(500);
  } finally {
    spy.mockRestore();
  }

  expect(await users.findOne({ _id: owner.id })).not.toBeNull();
  expect(await Profile.findOne({ userId: owner.id })).not.toBeNull();
  expect((await post("confirm", owner, { token, confirm: true })).status).toBe(204);
});
