import { randomUUID } from "node:crypto";
import express from "express";
import mongoose from "mongoose";
import request from "supertest";
import { betterAuth } from "better-auth";
import { toNodeHandler } from "better-auth/node";
import { afterAll, afterEach, beforeAll, expect, it, onTestFinished, vi } from "vitest";
import { auth, authMongoClient } from "../../auth.js";
import { setupAuthIndexes } from "../../database/auth-indexes.js";
import { sendEmail } from "../../email.js";
import Profile from "../../models/profile.js";
import { deleteAccountData } from "../../services/delete-account-data.js";
import { loginTestUser, registerTestUser, verifyTestUser } from "../helpers/auth.js";
import { waitForEmail } from "../helpers/mailpit.js";

const subjects = new Map();
const deletionAuth = betterAuth({
  ...auth.options,
  user: {
    ...auth.options.user,
    deleteUser: {
      enabled: true,
      deleteTokenExpiresIn: 15 * 60,
      async sendDeleteAccountVerification({ user, token }) {
        const url = new URL("/confirm-account-deletion", process.env.WEB_ORIGIN);
        url.searchParams.set("token", token);
        await sendEmail({
          to: user.email,
          subject: subjects.get(user.email),
          text: url.href,
        });
      },
      async beforeDelete(user) {
        await deleteAccountData(user.id);
      },
    },
  },
});

const app = express();
app.all("/api/auth/*splat", toNodeHandler(deletionAuth));

beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  expect(mongoose.connection.name).toBe("echosystem_test");
  await authMongoClient.connect();
  await setupAuthIndexes(authMongoClient.db());
  await Profile.createIndexes();
});

afterEach(() => {
  vi.restoreAllMocks();
  subjects.clear();
});

afterAll(async () => {
  await mongoose.disconnect();
  await authMongoClient.close();
});

async function signedInUser() {
  const account = await registerTestUser(app);
  await verifyTestUser(app, account.email);
  const { cookie } = await loginTestUser(app, account);
  return {
    email: account.email,
    cookie,
    id: new mongoose.Types.ObjectId(account.user.id),
  };
}

function submitDeletion(cookie, body) {
  const call = request(app)
    .post("/api/auth/delete-user")
    .set("Origin", process.env.WEB_ORIGIN);
  if (cookie) call.set("Cookie", cookie);
  return call.send(body);
}

async function requestToken(user) {
  const subject = `Confirm test deletion ${randomUUID()}`;
  subjects.set(user.email, subject);
  const response = await submitDeletion(user.cookie, {});
  expect(response.status).toBe(200);
  const message = await waitForEmail(user.email, { subject });
  const url = new URL(message.Text.trim());
  expect(url.origin).toBe(process.env.WEB_ORIGIN);
  expect(url.pathname).toBe("/confirm-account-deletion");
  const token = url.searchParams.get("token");
  expect(token).toBeTruthy();
  onTestFinished(async () => {
    await authMongoClient.db().collection("verification").deleteMany({
      identifier: `delete-account-${token}`,
    });
  });
  return token;
}

async function findUser(user) {
  return authMongoClient.db().collection("user").findOne({ _id: user.id });
}

it("keeps the account until the signed-in owner submits the emailed token", async () => {
  const owner = await signedInUser();
  const other = await signedInUser();
  const token = await requestToken(owner);
  expect(await findUser(owner)).not.toBeNull();

  expect((await submitDeletion(null, { token })).status).toBe(401);
  const wrongOwner = await submitDeletion(other.cookie, { token });
  expect(wrongOwner.status).toBe(404);
  expect(await findUser(owner)).not.toBeNull();
  expect(await findUser(other)).not.toBeNull();

  const replacement = await requestToken(owner);
  const confirmed = await submitDeletion(owner.cookie, { token: replacement });
  expect(confirmed.status).toBe(200);
  expect(confirmed.body.success).toBe(true);
  expect(await findUser(owner)).toBeNull();
  expect(await Profile.findOne({ userId: owner.id })).toBeNull();

  const session = await request(app)
    .get("/api/auth/get-session")
    .set("Cookie", owner.cookie);
  expect(session.body).toBeNull();
});

it("rolls back cleanup and requires a new email when cleanup fails", async () => {
  const owner = await signedInUser();
  const token = await requestToken(owner);
  const db = mongoose.connection.db;
  const getCollection = db.collection.bind(db);
  const accounts = getCollection("account");
  vi.spyOn(accounts, "deleteMany").mockRejectedValueOnce(new Error("Test cleanup failure"));
  const collections = vi.spyOn(db, "collection").mockImplementation(
    (name, options) => name === "account" ? accounts : getCollection(name, options)
  );

  const failed = await submitDeletion(owner.cookie, { token });
  collections.mockRestore();

  expect(failed.status).toBe(500);
  expect(await findUser(owner)).not.toBeNull();
  expect(await Profile.findOne({ userId: owner.id })).not.toBeNull();
  expect((await submitDeletion(owner.cookie, { token })).status).toBe(404);
  const replacement = await requestToken(owner);
  expect((await submitDeletion(owner.cookie, { token: replacement })).status).toBe(200);
  expect(await findUser(owner)).toBeNull();
});

it("can report failure after EchoSystem cleanup has already committed", async () => {
  const owner = await signedInUser();
  const token = await requestToken(owner);
  const context = await deletionAuth.$context;
  vi.spyOn(context.internalAdapter, "deleteUser")
    .mockRejectedValueOnce(new Error("Test failure in Better Auth's follow-up delete"));

  const response = await submitDeletion(owner.cookie, { token });

  expect(response.status).toBe(500);
  expect(await findUser(owner)).toBeNull();
  expect(await Profile.findOne({ userId: owner.id })).toBeNull();
  expect(await authMongoClient.db().collection("session").countDocuments({
    userId: owner.id,
  })).toBe(0);
});
