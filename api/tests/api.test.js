import assert from "node:assert/strict";
import { beforeAll, afterAll, test } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import app from "../app.js";
import { authMongoClient } from "../auth.js";
import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import { waitForEmail } from "./helpers/mailpit.js";

beforeAll(async () => {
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

afterAll(async () => {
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
  t.onTestFinished(async () => {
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
  // Create an active session to verify password reset revokes it.
  const loginBeforeReset = await request(app)
    .post("/api/auth/sign-in/email")
    .set("Origin", origin)
    .send({ email, password });

  assert.equal(loginBeforeReset.status, 200);
  assert.ok(loginBeforeReset.headers["set-cookie"]?.length);

  const oldSessionCookie = loginBeforeReset.headers["set-cookie"]
    .map((cookie) => cookie.split(";")[0])
    .join("; ");

  const resetRequest = await request(app)
    .post("/api/auth/request-password-reset")
    .set("Origin", origin)
    .send({
      email,
      redirectTo: `${origin}/reset-password`,
    });

  assert.equal(resetRequest.status, 200);

  const resetMessage = await waitForEmail(email, {
    subject: "Reset your password",
  });

  const resetLink = resetMessage.Text.match(/https?:\/\/[^\s]+/)?.[0];
  assert.ok(resetLink, "Reset email must contain a link");

  const resetUrl = new URL(resetLink);
  assert.equal(resetUrl.origin, process.env.BETTER_AUTH_URL);
  assert.ok(resetUrl.pathname.startsWith("/api/auth/reset-password/"));

  // Follow the backend link without requesting the frontend page.
  const resetRedirect = await request(app)
    .get(resetUrl.pathname + resetUrl.search);

  assert.equal(resetRedirect.status, 302);

  const destination = new URL(resetRedirect.headers.location);
  assert.equal(destination.origin, origin);
  assert.equal(destination.pathname, "/reset-password");

  const token = destination.searchParams.get("token");
  assert.ok(token, "Reset redirect must contain a token");

  const newPassword = "Replacement-Test-Password-953!";

  const reset = await request(app)
    .post("/api/auth/reset-password")
    .set("Origin", origin)
    .send({ token, newPassword });

  assert.equal(reset.status, 200);
  assert.equal(reset.body.status, true);

  const revokedSession = await request(app)
    .get("/api/me")
    .set("Cookie", oldSessionCookie);

  assert.equal(revokedSession.status, 401);

  const oldPasswordLogin = await request(app)
    .post("/api/auth/sign-in/email")
    .set("Origin", origin)
    .send({ email, password });

  assert.equal(oldPasswordLogin.status, 401);

  const newPasswordLogin = await request(app)
    .post("/api/auth/sign-in/email")
    .set("Origin", origin)
    .send({ email, password: newPassword });

  assert.equal(newPasswordLogin.status, 200);

  const reusedToken = await request(app)
    .post("/api/auth/reset-password")
    .set("Origin", origin)
    .send({ token, newPassword: "Another-Test-Password-064!" });

  assert.equal(reusedToken.status, 400);
});