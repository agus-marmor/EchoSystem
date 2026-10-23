import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import mongoose from "mongoose";
import request from "supertest";
import app from "../app.js";
import { authMongoClient } from "../auth.js";
import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import { waitForEmail } from "./helpers/mailpit.js";

before(async () => {
  await authMongoClient.connect();
  await mongoose.connect(process.env.MONGODB_URI);

  assert.equal(
    mongoose.connection.name,
    "echosystem_test",
    "Tests must use the test database"
  );
  await mongoose.connection.collection("profiles").createIndex(
    { username: 1 },
    { unique: true, name: "unique_username" }
  );

  await mongoose.connection.collection("profiles").createIndex(
    { userId: 1 },
    { unique: true, name: "unique_user_profile" }
  );
});

after(async () => {
  await mongoose.disconnect();
  await authMongoClient.close();
});

test("health reports a connected database", async () => {
  const response = await request(app).get("/health");

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {
    status: "ok",
    database: "connected",
  });
});

test("GET /api/me rejects an unauthenticated request", async () => {
  const response = await request(app).get("/api/me");

  assert.equal(response.status, 401);
  assert.equal(response.body.error, "Unauthorized");
});

test("profile creation requires authentication", async () => {
  const response = await request(app)
    .post("/api/profile")
    .send({
      username: "unauthenticated_test",
      displayName: "Unauthenticated Test",
    });

  assert.equal(response.status, 401);
  assert.equal(response.body.error, "Unauthorized");
});

test("authentication lifecycle and profile onboarding", { // First time setup of a user, including email verification and profile creation.
  timeout: 30000,
}, async (t) => {
  const email = `auth-${randomUUID()}@example.com`;
  const password = "Test-Only-Password-842!";
  const origin = process.env.WEB_ORIGIN;
  const database = authMongoClient.db();

  // Clean up only this test's user and associated accounts/sessions.
  t.after(async () => {
    assert.equal(database.databaseName, "echosystem_test");

    const user = await database.collection("user").findOne({ email });

    if (user) {
      const references = [user._id, user._id.toString()];

      await database.collection("session").deleteMany({
        userId: { $in: references },
      });
      await database.collection("account").deleteMany({
        userId: { $in: references },
      });
      await database.collection("profiles").deleteMany({
        userId: user._id,
      });
      await database.collection("user").deleteOne({ _id: user._id });

    }
  });

  const signup = await request(app)
    .post("/api/auth/sign-up/email")
    .set("Origin", origin)
    .send({
      name: "Integration Test",
      email,
      password,
      callbackURL: origin,
    });

  assert.equal(signup.status, 200);
  assert.equal(signup.body.user.emailVerified, false);

  const unverifiedLogin = await request(app)
    .post("/api/auth/sign-in/email")
    .set("Origin", origin)
    .send({ email, password });

  assert.equal(unverifiedLogin.status, 403);

  const message = await waitForEmail(email);
  const link = message.Text.match(/https?:\/\/[^\s]+/)?.[0];

  assert.ok(link, "Verification email must contain a link");

  const verificationUrl = new URL(link);

  assert.equal(
    verificationUrl.origin,
    process.env.BETTER_AUTH_URL
  );
  assert.equal(
    verificationUrl.pathname,
    "/api/auth/verify-email"
  );

  const verification = await request(app)
    .get(verificationUrl.pathname + verificationUrl.search);

  assert.equal(verification.status, 302);

  const user = await database.collection("user").findOne({ email });

  assert.ok(user._id instanceof ObjectId);
  assert.equal(user.emailVerified, true);

  const login = await request(app)
    .post("/api/auth/sign-in/email")
    .set("Origin", origin)
    .send({ email, password });

  assert.equal(login.status, 200);

  const cookies = login.headers["set-cookie"];
  assert.ok(cookies?.length, "Login must issue a session cookie");

  const cookieHeader = cookies
    .map((cookie) => cookie.split(";")[0])
    .join("; ");

  const me = await request(app)
    .get("/api/me")
    .set("Cookie", cookieHeader);

  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, email);
  assert.equal(me.body.user.emailVerified, true);

  const missingProfile = await request(app)
    .get("/api/profile/me")
    .set("Cookie", cookieHeader);

  assert.equal(missingProfile.status, 404);

  const username = `test_${randomUUID().replaceAll("-", "").slice(0, 20)}`;

  const createdProfile = await request(app)
    .post("/api/profile")
    .set("Origin", origin)
    .set("Cookie", cookieHeader)
    .send({
      username,
      displayName: "Integration Test",
      userId: "000000000000000000000999",
    });

  assert.equal(createdProfile.status, 201);
  assert.equal(createdProfile.body.profile.username, username);

  // The backend must use the session identity, not the submitted userId.
  assert.equal(
    createdProfile.body.profile.userId,
    user._id.toString()
  );

  const retrievedProfile = await request(app)
    .get("/api/profile/me")
    .set("Cookie", cookieHeader);

  assert.equal(retrievedProfile.status, 200);
  assert.equal(
    retrievedProfile.body.profile._id,
    createdProfile.body.profile._id
  );

  const duplicateProfile = await request(app)
    .post("/api/profile")
    .set("Origin", origin)
    .set("Cookie", cookieHeader)
    .send({
      username: `${username}_2`,
      displayName: "Second Profile",
    });

  assert.equal(duplicateProfile.status, 409);
  const logout = await request(app)
    .post("/api/auth/sign-out")
    .set("Origin", origin)
    .set("Cookie", cookieHeader)
    .send({});

  assert.equal(logout.status, 200);

  // Reuse the old cookie to verify server-side session invalidation.
  const afterLogout = await request(app)
    .get("/api/me")
    .set("Cookie", cookieHeader);

  assert.equal(afterLogout.status, 401);
});