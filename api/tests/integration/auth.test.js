import assert from "node:assert/strict";
import { beforeAll, afterAll, describe, it, vi } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import { ObjectId } from "mongodb";
import app from "../../app.js";
import { authMongoClient } from "../../auth.js";
import { waitForEmail } from "../helpers/mailpit.js";
import { setupAuthIndexes } from "../../database/auth-indexes.js";
import {registerTestUser, cleanupTestUser, verifyTestUser, loginTestUser } from "../helpers/auth.js";
import Profile from "../../models/profile.js";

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


describe("Protected endpoints", () => {
  it("GET /api/me rejects an unauthenticated request", async () => {
    const response = await request(app).get("/api/me");

    assert.equal(response.status, 401);
    assert.equal(response.body.error, "Unauthorized");
  });

});

describe("Email verification", () => {
  it("rejects login before email verification", async (t) => {
    const database = authMongoClient.db();
    const account = await registerTestUser(app);

    t.onTestFinished(async () => {
      await cleanupTestUser(database, account.email);
    });

    assert.equal(account.user.emailVerified, false);

    const response = await request(app)
      .post("/api/auth/sign-in/email")
      .set("Origin", process.env.WEB_ORIGIN)
      .send({
        email: account.email,
        password: account.password,
      });

    assert.equal(response.status, 403);
  });

  it("allows login after email verification", async (t) => {
    const database = authMongoClient.db();
    const account = await registerTestUser(app);

    t.onTestFinished(async () => {
      await cleanupTestUser(database, account.email);
    });

    await verifyTestUser(app, account.email);

    const { cookie } = await loginTestUser(app, account);

    const response = await request(app)
      .get("/api/me")
      .set("Cookie", cookie);

    assert.equal(response.status, 200);
    assert.equal(response.body.user.id, account.user.id);
    assert.equal(response.body.user.emailVerified, true);
  });
});

describe("Sessions", () => {
  it("rejects the previous session after logout", async (t) => {
    const database = authMongoClient.db();
    const account = await registerTestUser(app);

    t.onTestFinished(async () => {
      await cleanupTestUser(database, account.email);
    });

    await verifyTestUser(app, account.email);

    const { cookie } = await loginTestUser(app, account);

    const logout = await request(app)
      .post("/api/auth/sign-out")
      .set("Origin", process.env.WEB_ORIGIN)
      .set("Cookie", cookie)
      .send({});

    assert.equal(logout.status, 200);

    const response = await request(app)
      .get("/api/me")
      .set("Cookie", cookie);

    assert.equal(response.status, 401);
  });
});
describe("Password reset", () => {
  it("changes the password, revokes sessions, and rejects token reuse", async (t) => {
    const database = authMongoClient.db();
    const account = await registerTestUser(app);

    t.onTestFinished(async () => {
      await cleanupTestUser(database, account.email);
    });

    await verifyTestUser(app, account.email);

    const { cookie } = await loginTestUser(app, account);
    const origin = process.env.WEB_ORIGIN;

    const resetRequest = await request(app)
      .post("/api/auth/request-password-reset")
      .set("Origin", origin)
      .send({
        email: account.email,
        redirectTo: `${origin}/reset-password`,
      });

    assert.equal(resetRequest.status, 200);

    const message = await waitForEmail(account.email, {
      subject: "Reset your password",
    });

    const link = message.Text.match(/https?:\/\/[^\s]+/)?.[0];

    assert.ok(link, "Reset email must contain a link");

    const resetUrl = new URL(link);

    assert.equal(resetUrl.origin, process.env.BETTER_AUTH_URL);
    assert.ok(
      resetUrl.pathname.startsWith("/api/auth/reset-password/")
    );

    const redirect = await request(app)
      .get(resetUrl.pathname + resetUrl.search);

    assert.equal(redirect.status, 302);

    const destination = new URL(redirect.headers.location);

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
      .set("Cookie", cookie);

    assert.equal(revokedSession.status, 401);

    const oldPasswordLogin = await request(app)
      .post("/api/auth/sign-in/email")
      .set("Origin", origin)
      .send({
        email: account.email,
        password: account.password,
      });

    assert.equal(oldPasswordLogin.status, 401);

    await loginTestUser(app, {
      email: account.email,
      password: newPassword,
    });

    const reusedToken = await request(app)
      .post("/api/auth/reset-password")
      .set("Origin", origin)
      .send({
        token,
        newPassword: "Another-Test-Password-064!",
      });

    assert.equal(reusedToken.status, 400);
  });
});

describe("Profile preparation during login", () => {
  it("recreates a missing profile before issuing a session", async (t) => {
    const database = authMongoClient.db();
    const account = await registerTestUser(app);

    t.onTestFinished(async () => {
      await cleanupTestUser(database, account.email);
    });

    await verifyTestUser(app, account.email);

    const userId = new ObjectId(account.user.id);

    await database.collection("profiles").deleteOne({ userId });

    const { cookie } = await loginTestUser(app, account);

    const response = await request(app)
      .get("/api/profile/me")
      .set("Cookie", cookie);

    assert.equal(response.status, 200);
    assert.equal(response.body.profile.userId, account.user.id);
    assert.match(
      response.body.profile.username,
      /^[a-z0-9_]{3,30}$/
    );

    assert.equal(
      await database.collection("profiles").countDocuments({ userId }),
      1
    );
  });

  it("does not issue a session when profile preparation fails", async (t) => {
    const database = authMongoClient.db();
    const account = await registerTestUser(app);

    t.onTestFinished(async () => {
      await cleanupTestUser(database, account.email);
    });

    await verifyTestUser(app, account.email);

    const sessionFilter = {
      userId: {
        $in: [
          new ObjectId(account.user.id),
          account.user.id,
        ],
      },
    };

    const before = await database.collection("session")
      .countDocuments(sessionFilter);

    const profileLookup = vi
      .spyOn(Profile, "findOne")
      .mockRejectedValueOnce(
        new Error("Simulated profile lookup failure")
      );

    let response;

    try {
      response = await request(app)
        .post("/api/auth/sign-in/email")
        .set("Origin", process.env.WEB_ORIGIN)
        .send({
          email: account.email,
          password: account.password,
        });

      assert.equal(profileLookup.mock.calls.length, 1);
    } finally {
      profileLookup.mockRestore();
    }

    assert.equal(response.status, 500);
    assert.equal(
      response.body.message,
      "Unable to prepare your profile. Please try again later."
    );

    assert.equal(
      await database.collection("session").countDocuments(sessionFilter),
      before
    );
  });
});

describe("Authentication lifecycle", () => {
  it("registers, verifies, signs in, and signs out", async (t) => {
    const database = authMongoClient.db();
    const account = await registerTestUser(app);

    t.onTestFinished(async () => {
      await cleanupTestUser(database, account.email);
    });

    assert.equal(account.user.emailVerified, false);

    const userId = new ObjectId(account.user.id);
    const profile = await database.collection("profiles")
      .findOne({ userId });

    assert.ok(profile, "Signup must automatically create a profile");
    assert.equal(profile.displayName, account.name);
    assert.equal(
      profile.username,
      account.email.split("@")[0]
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, "_")
        .slice(0, 30)
    );

    await verifyTestUser(app, account.email);

    const verifiedUser = await database.collection("user")
      .findOne({ _id: userId });

    assert.ok(verifiedUser);
    assert.equal(verifiedUser.emailVerified, true);

    const { cookie } = await loginTestUser(app, account);

    const me = await request(app)
      .get("/api/me")
      .set("Cookie", cookie);

    assert.equal(me.status, 200);
    assert.equal(me.body.user.id, account.user.id);
    assert.equal(me.body.user.email, account.email);
    assert.equal(me.body.user.emailVerified, true);

    const currentProfile = await request(app)
      .get("/api/profile/me")
      .set("Cookie", cookie);

    assert.equal(currentProfile.status, 200);
    assert.equal(
      currentProfile.body.profile._id,
      profile._id.toString()
    );
    assert.equal(
      currentProfile.body.profile.userId,
      account.user.id
    );

    const logout = await request(app)
      .post("/api/auth/sign-out")
      .set("Origin", process.env.WEB_ORIGIN)
      .set("Cookie", cookie)
      .send({});

    assert.equal(logout.status, 200);

    const afterLogout = await request(app)
      .get("/api/me")
      .set("Cookie", cookie);

    assert.equal(afterLogout.status, 401);
  });
});