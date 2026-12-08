import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import request from "supertest";
import app from "../../app.js";
import { authMongoClient } from "../../auth.js";
import Profile from "../../models/profile.js";
import {
  registerTestUser,
  verifyTestUser,
  loginTestUser,
} from "../helpers/auth.js";

const BASE_URL = "/api/public-profiles";

beforeAll(async () => {
  if (new URL(process.env.MONGODB_URI).pathname !== "/echosystem_test") {
    throw new Error("Public profile tests require echosystem_test");
  }
  await authMongoClient.connect();
  await mongoose.connect(process.env.MONGODB_URI);
  await Profile.createCollection();
  await Profile.createIndexes();
});

afterAll(async () => {
  await mongoose.disconnect();
  await authMongoClient.close();
});

// Seed only the profile needed for a test and remove it afterward.
async function createProfile(t, fields = {}) {
  const _id = new mongoose.Types.ObjectId();
  t.onTestFinished(async () => {
    await Profile.deleteOne({ _id });
  });
  return Profile.create({
    _id,
    userId: new mongoose.Types.ObjectId(),
    username: `pub_${randomUUID().replaceAll("-", "").slice(0, 16)}`,
    displayName: "Public Test Listener",
    ...fields,
  });
}

describe("GET /api/public-profiles/:id", () => {
  it("returns exactly the allowed fields without authentication", async (t) => {
    const profile = await createProfile(t, {
      bio: "I love music.",
      avatarUrl: "https://example.com/avatar.png",
      favoriteGenres: ["Jazz", "Rock"],
    });

    const response = await request(app).get(`${BASE_URL}/${profile._id}`);

    expect(response.status).toBe(200);
    expect(response.body).toStrictEqual({
      profile: {
        _id: profile._id.toString(),
        username: profile.username,
        displayName: profile.displayName,
        bio: profile.bio,
        avatarUrl: profile.avatarUrl,
        favoriteGenres: ["Jazz", "Rock"],
      },
    });
  });

  it("returns a profile without optional fields", async (t) => {
    const profile = await createProfile(t);
    const response = await request(app).get(`${BASE_URL}/${profile._id}`);

    expect(response.status).toBe(200);
    expect(response.body).toStrictEqual({
      profile: {
        _id: profile._id.toString(),
        username: profile.username,
        displayName: profile.displayName,
      },
    });
  });

  it.each([
    "alice",
    "123",
    "a".repeat(23),
    "a".repeat(25),
    "g".repeat(24),
  ])("returns 400 for malformed ID %s", async (id) => {
    const response = await request(app).get(`${BASE_URL}/${id}`);
    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Invalid profile ID");
  });

  it("returns 404 for a valid but nonexistent ID", async () => {
    const id = new mongoose.Types.ObjectId();
    const response = await request(app).get(`${BASE_URL}/${id}`);
    expect(response.status).toBe(404);
    expect(response.body.error).toBe("Profile not found");
  });

  it("reflects authenticated profile edits and preserves the public ID URL", async () => {
    // The existing helper registers automatic account cleanup.
    const account = await registerTestUser(app);
    await verifyTestUser(app, account.email);
    const { cookie } = await loginTestUser(app, account);

    const initial = await request(app)
      .get("/api/profile/me")
      .set("Cookie", cookie);
    expect(initial.status).toBe(200);
    const id = initial.body.profile._id;
    const before = await request(app).get(`${BASE_URL}/${id}`);
    expect(before.status).toBe(200);
    expect(before.body.profile.username).toBe(initial.body.profile.username);

    const changes = {
      username: `new_${randomUUID().replaceAll("-", "").slice(0, 16)}`,
      displayName: "Updated Listener",
      bio: "Updated bio",
      avatarUrl: "https://example.com/new.png",
      favoriteGenres: ["Indie"],
    };
    const updated = await request(app)
      .patch("/api/profile/me")
      .set("Origin", process.env.WEB_ORIGIN)
      .set("Cookie", cookie)
      .send(changes);
    expect(updated.status).toBe(200);

    const after = await request(app).get(`${BASE_URL}/${id}`);
    expect(after.status).toBe(200);
    expect(after.body).toStrictEqual({ profile: { _id: id, ...changes } });
  });
});
