import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { beforeAll, afterAll, test, vi } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import { ObjectId } from "mongodb";
import app from "../app.js";
import { authMongoClient } from "../auth.js";
import { waitForEmail } from "./helpers/mailpit.js";
import { setupAuthIndexes } from "../database/auth-indexes.js";
import Profile from "../models/profile.js";

beforeAll(async () => {
  await authMongoClient.connect();
  await mongoose.connect(process.env.MONGODB_URI);
  await setupAuthIndexes(mongoose.connection.db);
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

function sessionCookie(response) {
  const cookies = response.headers["set-cookie"];

  assert.ok(cookies?.length, "Login must issue a session cookie");

  return cookies
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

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

test("profile updates require authentication", async () => {
  const response = await request(app)
    .patch("/api/profile/me")
    .send({ username: "unauthenticated_test" });

  assert.equal(response.status, 401);
  assert.equal(response.body.error, "Unauthorized");
});

test(
  "authentication lifecycle, automatic profiles, and profile settings",
  { timeout: 30000 },
  async (t) => {
    const email = `auth-${randomUUID()}@example.com`;
    const password = "Test-Only-Password-842!";
    const origin = process.env.WEB_ORIGIN;
    const database = authMongoClient.db();
    const otherProfileId = new ObjectId();
    const otherUserId = new ObjectId();
    const takenUsername =
      `taken_${randomUUID().replaceAll("-", "").slice(0, 16)}`;

    // Clean up only this test's user and associated records.
    t.onTestFinished(async () => {
      await database.collection("profiles").deleteOne({
        _id: otherProfileId,
      });
      assert.equal(database.databaseName, "echosystem_test");

      const user = await database.collection("user").findOne({ email });

      if (!user) {
        return;
      }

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

    const signupUserId = new ObjectId(signup.body.user.id);
    const signupProfile = await database
      .collection("profiles")
      .findOne({ userId: signupUserId });

    assert.ok(signupProfile, "Signup must automatically create a profile");
    assert.equal(signupProfile.displayName, "Integration Test");
    assert.equal(
      signupProfile.username,
      email.split("@")[0]
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, "_")
        .slice(0, 30)
    );

    const unverifiedLogin = await request(app)
      .post("/api/auth/sign-in/email")
      .set("Origin", origin)
      .send({ email, password });

    assert.equal(unverifiedLogin.status, 403);

    const message = await waitForEmail(email);
    const link = message.Text.match(/https?:\/\/[^\s]+/)?.[0];

    assert.ok(link, "Verification email must contain a link");

    const verificationUrl = new URL(link);

    assert.equal(verificationUrl.origin, process.env.BETTER_AUTH_URL);
    assert.equal(verificationUrl.pathname, "/api/auth/verify-email");

    const verification = await request(app)
      .get(verificationUrl.pathname + verificationUrl.search);

    assert.equal(verification.status, 302);

    const user = await database.collection("user").findOne({ email });

    assert.ok(user);
    assert.ok(user._id instanceof ObjectId);
    assert.equal(user.emailVerified, true);

    const login = await request(app)
      .post("/api/auth/sign-in/email")
      .set("Origin", origin)
      .send({ email, password });

    assert.equal(login.status, 200);

    const cookieHeader = sessionCookie(login);

    const me = await request(app)
      .get("/api/me")
      .set("Cookie", cookieHeader);

    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, email);
    assert.equal(me.body.user.emailVerified, true);

    const initialProfile = await request(app)
      .get("/api/profile/me")
      .set("Cookie", cookieHeader);

    assert.equal(initialProfile.status, 200);
    assert.equal(
      initialProfile.body.profile._id,
      signupProfile._id.toString()
    );
    assert.equal(
      initialProfile.body.profile.userId,
      user._id.toString()
    );
    assert.equal(
      initialProfile.body.profile.displayName,
      "Integration Test"
    );
    assert.match(
      initialProfile.body.profile.username,
      /^[a-z0-9_]{3,30}$/
    );

    const username =
      `test_${randomUUID().replaceAll("-", "").slice(0, 20)}`;

    const updatedProfile = await request(app)
      .patch("/api/profile/me")
      .set("Origin", origin)
      .set("Cookie", cookieHeader)
      .send({
        username,
        displayName: "Updated Integration Test",
      });

    assert.equal(updatedProfile.status, 200);
    assert.equal(updatedProfile.body.profile.username, username);
    assert.equal(
      updatedProfile.body.profile.displayName,
      "Updated Integration Test"
    );
    assert.equal(
      updatedProfile.body.profile._id,
      initialProfile.body.profile._id
    );
    assert.equal(
      updatedProfile.body.profile.userId,
      user._id.toString()
    );

    for (const protectedUpdate of [
      { userId: "000000000000000000000999" },
      { _id: "000000000000000000000999" },
      { createdAt: new Date().toISOString() },
      { updatedAt: new Date().toISOString() },
      { __v: 100 },
    ]) {
      const response = await request(app)
        .patch("/api/profile/me")
        .set("Cookie", cookieHeader)
        .send(protectedUpdate);

      assert.equal(response.status, 400);
    }

    const retrievedProfile = await request(app)
      .get("/api/profile/me")
      .set("Cookie", cookieHeader);

    assert.equal(retrievedProfile.status, 200);
    assert.equal(
      retrievedProfile.body.profile._id,
      initialProfile.body.profile._id
    );
    assert.equal(retrievedProfile.body.profile.username, username);
    assert.equal(
      retrievedProfile.body.profile.displayName,
      "Updated Integration Test"
    );
    assert.equal(
      retrievedProfile.body.profile.userId,
      user._id.toString()
    );

    const optionalFields = {
      bio: "Always discovering new music.",
      avatarUrl: "https://example.com/avatar.png",
      favoriteGenres: ["Jazz", "Latin Rock"],
    };

    const updatedDetails = await request(app)
      .patch("/api/profile/me")
      .set("Cookie", cookieHeader)
      .send(optionalFields);

    assert.equal(updatedDetails.status, 200);

    for (const [field, value] of Object.entries(optionalFields)) {
      assert.deepEqual(updatedDetails.body.profile[field], value);
    }

    assert.equal(updatedDetails.body.profile.username, username);
    assert.equal(
      updatedDetails.body.profile._id,
      initialProfile.body.profile._id
    );

    for (const invalidUpdate of [
      {},
      { username: "ab" },
      { username: "invalid name!" },
      { displayName: "   " },
      { displayName: "a".repeat(81) },
      { bio: "a".repeat(501) },
      { bio: null },
      { avatarUrl: "not-a-url" },
      { avatarUrl: "javascript:alert(1)" },
      { avatarUrl: "https://user:password@example.com/avatar.png" },
      { favoriteGenres: ["Jazz", " jazz "] },
      { favoriteGenres: [""] },
      { favoriteGenres: [123] },
      {
        favoriteGenres: Array.from(
          { length: 11 },
          (_, i) => `Genre ${i}`
        ),
      },
    ]) {
      const response = await request(app)
        .patch("/api/profile/me")
        .set("Cookie", cookieHeader)
        .send(invalidUpdate);

      assert.equal(response.status, 400);
    }

    const unchangedDetails = await request(app)
      .get("/api/profile/me")
      .set("Cookie", cookieHeader);

    assert.equal(unchangedDetails.status, 200);
    assert.equal(unchangedDetails.body.profile.username, username);
    assert.equal(
      unchangedDetails.body.profile.displayName,
      "Updated Integration Test"
    );

    for (const [field, value] of Object.entries(optionalFields)) {
      assert.deepEqual(unchangedDetails.body.profile[field], value);
    }

    const clearedDetails = await request(app)
      .patch("/api/profile/me")
      .set("Cookie", cookieHeader)
      .send({
        bio: "",
        avatarUrl: "",
        favoriteGenres: [],
      });

    assert.equal(clearedDetails.status, 200);
    assert.equal(clearedDetails.body.profile.bio, "");
    assert.equal(clearedDetails.body.profile.avatarUrl, "");
    assert.deepEqual(clearedDetails.body.profile.favoriteGenres, []);

    const now = new Date();

    await database.collection("profiles").insertOne({
      _id: otherProfileId,
      userId: otherUserId,
      username: takenUsername,
      displayName: "Other Profile",
      createdAt: now,
      updatedAt: now,
    });

    const usernameConflict = await request(app)
      .patch("/api/profile/me")
      .set("Cookie", cookieHeader)
      .send({ username: takenUsername });

    assert.equal(usernameConflict.status, 409);

    // Submitting another user's ID must not redirect the update.
    const foreignOwnershipUpdate = await request(app)
      .patch("/api/profile/me")
      .set("Cookie", cookieHeader)
      .send({
        userId: otherUserId.toHexString(),
        displayName: "Unauthorized Change",
      });

    assert.equal(foreignOwnershipUpdate.status, 400);

    const otherProfile = await database.collection("profiles").findOne({
      _id: otherProfileId,
    });

    assert.equal(otherProfile.displayName, "Other Profile");
    assert.equal(otherProfile.username, takenUsername);

    const profileAfterConflict = await request(app)
      .get("/api/profile/me")
      .set("Cookie", cookieHeader);

    assert.equal(profileAfterConflict.status, 200);
    assert.equal(profileAfterConflict.body.profile.username, username);
    assert.equal(
      profileAfterConflict.body.profile.displayName,
      "Updated Integration Test"
    );

    // The legacy creation endpoint must not create a second profile.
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

    const afterLogout = await request(app)
      .get("/api/me")
      .set("Cookie", cookieHeader);

    assert.equal(afterLogout.status, 401);

    const loginBeforeReset = await request(app)
      .post("/api/auth/sign-in/email")
      .set("Origin", origin)
      .send({ email, password });

    assert.equal(loginBeforeReset.status, 200);

    const oldSessionCookie = sessionCookie(loginBeforeReset);

    // Subsequent logins must preserve edits and avoid duplicate profiles.
    const profileAfterLogin = await request(app)
      .get("/api/profile/me")
      .set("Cookie", oldSessionCookie);

    assert.equal(profileAfterLogin.status, 200);
    assert.equal(
      profileAfterLogin.body.profile._id,
      initialProfile.body.profile._id
    );
    assert.equal(profileAfterLogin.body.profile.username, username);
    assert.equal(
      profileAfterLogin.body.profile.displayName,
      "Updated Integration Test"
    );
    assert.equal(
      await database.collection("profiles").countDocuments({
        userId: user._id,
      }),
      1
    );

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

    const resetLink = resetMessage.Text
      .match(/https?:\/\/[^\s]+/)?.[0];

    assert.ok(resetLink, "Reset email must contain a link");

    const resetUrl = new URL(resetLink);

    assert.equal(resetUrl.origin, process.env.BETTER_AUTH_URL);
    assert.ok(
      resetUrl.pathname.startsWith("/api/auth/reset-password/")
    );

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
      .send({
        token,
        newPassword: "Another-Test-Password-064!",
      });

    assert.equal(reusedToken.status, 400);
    await database.collection("profiles").deleteOne({
      userId: user._id,
    });

    const recoveryLogin = await request(app)
      .post("/api/auth/sign-in/email")
      .set("Origin", origin)
      .send({ email, password: newPassword });

    assert.equal(recoveryLogin.status, 200);

    const recoveredProfile = await request(app)
      .get("/api/profile/me")
      .set("Cookie", sessionCookie(recoveryLogin));

    assert.equal(recoveredProfile.status, 200);
    assert.equal(
      recoveredProfile.body.profile.userId,
      user._id.toString()
    );
    assert.match(
      recoveredProfile.body.profile.username,
      /^[a-z0-9_]{3,30}$/
    );
    assert.equal(
      await database.collection("profiles").countDocuments({
        userId: user._id,
      }),
      1
    );
    const sessionFilter = {
      userId: { $in: [user._id, user._id.toString()] },
    };

    const sessionsBeforeFailure = await database
      .collection("session")
      .countDocuments(sessionFilter);

    // Simulate a database failure while preparing the profile for login.
    const profileLookup = vi
      .spyOn(Profile, "findOne")
      .mockRejectedValueOnce(new Error("Simulated profile lookup failure"));

    try {
      const failedLogin = await request(app)
        .post("/api/auth/sign-in/email")
        .set("Origin", origin)
        .send({ email, password: newPassword });

      assert.equal(failedLogin.status, 500);
      assert.equal(
        failedLogin.body.message,
        "Unable to prepare your profile. Please try again later."
      );

      assert.equal(
        await database.collection("session").countDocuments(sessionFilter),
        sessionsBeforeFailure,
        "Failed profile preparation must not create a session"
      );
    } finally {
      profileLookup.mockRestore();
    }
  }
);