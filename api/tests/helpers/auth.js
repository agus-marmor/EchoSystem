import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { waitForEmail } from "./mailpit.js";
import { ObjectId } from "mongodb";
import { onTestFinished } from "vitest";
import { authMongoClient } from "../../auth.js";

export function sessionCookie(response) {
  const cookies = response.headers["set-cookie"];

  assert.ok(cookies?.length, "Login must issue a session cookie");

  return cookies
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

export async function registerTestUser(app) {
  const credentials = {
    name: "Integration Test",
    email: `auth-${randomUUID()}@example.com`,
    password: "Test-Only-Password-842!",
  };

  const database = authMongoClient.db();

  onTestFinished(async () => {
    await cleanupTestUser(database, credentials.email);
  });

  const response = await request(app)
    .post("/api/auth/sign-up/email")
    .set("Origin", process.env.WEB_ORIGIN)
    .send({
      ...credentials,
      callbackURL: process.env.WEB_ORIGIN,
    });

  assert.equal(response.status, 200);
  assert.ok(response.body.user?.id);

  return {
    ...credentials,
    user: response.body.user,
    response,
  };
}

export async function verifyTestUser(app, email) {
  const message = await waitForEmail(email);
  const link = message.Text.match(/https?:\/\/[^\s]+/)?.[0];

  assert.ok(link, "Verification email must contain a link");

  const url = new URL(link);

  assert.equal(url.origin, process.env.BETTER_AUTH_URL);
  assert.equal(url.pathname, "/api/auth/verify-email");

  const response = await request(app)
    .get(url.pathname + url.search);

  assert.equal(response.status, 302);

  return response;
}

export async function loginTestUser(app, { email, password }) {
  const response = await request(app)
    .post("/api/auth/sign-in/email")
    .set("Origin", process.env.WEB_ORIGIN)
    .send({ email, password });

  assert.equal(response.status, 200);

  return {
    response,
    cookie: sessionCookie(response),
  };
}

export async function cleanupTestUser(database, email) {
  assert.equal(
    database.databaseName,
    "echosystem_test",
    "Cleanup must only run against the test database"
  );

  const user = await database.collection("user").findOne({ email });

  if (!user) {
    return;
  }

  const references = [
    user._id,
    user._id.toString(),
    new ObjectId(user._id.toString()),
  ];

  await database.collection("session").deleteMany({
    userId: { $in: references },
  });

  await database.collection("account").deleteMany({
    userId: { $in: references },
  });

  await database.collection("profiles").deleteMany({
    userId: { $in: references },
  });

  await database.collection("user").deleteOne({
    _id: user._id,
  });
}