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

const BASE_URL = "/api/profile/search";
const newTerm = () => `s${randomUUID().replaceAll("-", "").slice(0, 12)}`;

beforeAll(async () => {
  if (new URL(process.env.MONGODB_URI).pathname !== "/echosystem_test") {
    throw new Error("Profile search tests require echosystem_test");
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

async function authenticate() {
  const account = await registerTestUser(app);
  await verifyTestUser(app, account.email);
  const { cookie } = await loginTestUser(app, account);
  return cookie;
}

function search(cookie, q) {
  const req = request(app).get(BASE_URL).set("Cookie", cookie);
  return q === undefined ? req : req.query({ q });
}

// Unique fixture IDs permit targeted cleanup, even after failed assertions.
async function seed(t, rows) {
  const docs = rows.map((row) => ({
    _id: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    ...row,
  }));
  t.onTestFinished(async () => {
    await Profile.deleteMany({ _id: { $in: docs.map((doc) => doc._id) } });
  });
  return Profile.insertMany(docs);
}

describe("GET /api/profile/search", () => {
  it("requires authentication", async () => {
    const response = await request(app).get(BASE_URL).query({ q: "alice" });
    expect(response.status).toBe(401);
  });

  it("rejects missing, short, long, blank and repeated queries", async () => {
    const cookie = await authenticate();
    for (const q of [undefined, "a", " ", "a".repeat(51), ["alice", "bob"]]) {
      const response = await search(cookie, q);
      expect(response.status).toBe(400);
    }
  });

  it("matches partial usernames and display names, ignoring case and surrounding spaces", async (t) => {
    const cookie = await authenticate();
    const term = newTerm();
    const [usernameMatch, nameMatch] = await seed(t, [
      { username: `aa_${term}_zz`, displayName: "Listener One" },
      { username: `${newTerm()}_other`, displayName: `Music ${term.toUpperCase()} Fan` },
      { username: newTerm(), displayName: "Unrelated Listener" },
    ]);

    const response = await search(cookie, `  ${term.toUpperCase()}  `);
    expect(response.status).toBe(200);
    expect(response.body.profiles.map((p) => p._id).sort()).toEqual(
      [usernameMatch._id.toString(), nameMatch._id.toString()].sort()
    );
  });

  it("returns only the allowed search fields", async (t) => {
    const cookie = await authenticate();
    const term = newTerm();
    const [profile] = await seed(t, [{
      username: term,
      displayName: "Search Listener",
      avatarUrl: "https://example.com/avatar.png",
      bio: "Not part of the search response",
      favoriteGenres: ["Jazz"],
    }]);
    const response = await search(cookie, term);
    expect(response.status).toBe(200);
    expect(response.body).toStrictEqual({
      profiles: [{
        _id: profile._id.toString(),
        username: term,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
      }],
    });
  });

  it("returns an empty array when no profiles match", async () => {
    const cookie = await authenticate();
    const response = await search(cookie, newTerm());
    expect(response.status).toBe(200);
    expect(response.body).toStrictEqual({ profiles: [] });
  });

  it("treats regex metacharacters as literal text", async (t) => {
    const cookie = await authenticate();
    const term = newTerm();
    const [literal] = await seed(t, [
      { username: newTerm(), displayName: `${term}.*` },
      { username: newTerm(), displayName: `${term}abc` },
    ]);
    const response = await search(cookie, `${term}.*`);
    expect(response.status).toBe(200);
    expect(response.body.profiles.map((p) => p._id)).toEqual([literal._id.toString()]);
  });

  it("ranks all six match types and sorts equal scores by username", async (t) => {
    const cookie = await authenticate();
    const term = newTerm();
    const rows = await seed(t, [
      { username: `aa_${term}`, displayName: "Username substring" },
      { username: `aa_${newTerm()}`, displayName: `Fan of ${term}` },
      { username: `${term}_z`, displayName: "Username prefix Z" },
      { username: `bb_${newTerm()}`, displayName: `${term} Listener` },
      { username: term, displayName: "Exact username" },
      { username: `cc_${newTerm()}`, displayName: term.toUpperCase() },
      { username: `${term}_a`, displayName: "Username prefix A" },
    ]);
    const response = await search(cookie, term);
    expect(response.status).toBe(200);
    expect(response.body.profiles.map((p) => p._id)).toEqual(
      [4, 6, 2, 5, 3, 0, 1].map((index) => rows[index]._id.toString())
    );
  });

  it("applies the 25-result limit after relevance sorting", async (t) => {
    const cookie = await authenticate();
    const term = newTerm();
    const rows = await seed(t, [
      ...Array.from({ length: 30 }, (_, i) => ({
        username: `aa${String(i).padStart(2, "0")}_${term}`,
        displayName: "Substring match",
      })),
      { username: term, displayName: "Exact match" },
    ]);
    const response = await search(cookie, term);
    expect(response.status).toBe(200);
    expect(response.body.profiles).toHaveLength(25);
    expect(response.body.profiles.map((p) => p._id)).toEqual(
      [rows[30], ...rows.slice(0, 24)].map((p) => p._id.toString())
    );
  });
});
