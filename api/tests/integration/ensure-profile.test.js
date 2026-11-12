import { randomUUID } from "node:crypto";
import { beforeAll, afterAll, afterEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import Profile from "../../models/profile.js";
import { ensureProfile } from "../../services/ensure-profile.js";

const testUserIds = [];

async function createUser(overrides = {}) {
  const id = new mongoose.Types.ObjectId();
  testUserIds.push(id);

  const user = {
    id: id.toHexString(),
    email: `test_${randomUUID().replaceAll("-", "").slice(0, 16)}@example.com`,
    name: "Profile Test",
    ...overrides,
  };

  await mongoose.connection.db.collection("user").insertOne({
    _id: id,
    email: user.email,
    name: user.name,
  });

  return user;
}

beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI);

  expect(mongoose.connection.name).toBe("echosystem_test");

  await Profile.createIndexes();
});

afterEach(async () => {
  expect(mongoose.connection.name).toBe("echosystem_test");

  await Profile.deleteMany({
    userId: { $in: testUserIds },
  });

  await mongoose.connection.db.collection("user").deleteMany({
    _id: { $in: testUserIds },
  });

  testUserIds.length = 0;
});

afterAll(async () => {
  await mongoose.disconnect();
});

describe("Automatic profile creation", () => {
  it("allocates distinct usernames for matching email prefixes", async () => {
    const prefix =
      `music_${randomUUID().replaceAll("-", "").slice(0, 12)}`;

    const first = await ensureProfile(
      await createUser({ email: `${prefix}@example.com` })
    );

    const second = await ensureProfile(
      await createUser({ email: `${prefix}@example.org` })
    );

    expect(first.username).toBe(prefix);
    expect(second.username).not.toBe(first.username);
    expect(second.username).toMatch(/^[a-z0-9_]{3,30}$/);
    expect(second.username.startsWith(`${prefix}_`)).toBe(true);
  });

  it("preserves an existing profile and its edited fields", async () => {
    const user = await createUser();
    const original = await ensureProfile(user);
    const editedUsername =
      `edited_${randomUUID().replaceAll("-", "").slice(0, 12)}`;

    await Profile.updateOne(
      { _id: original._id },
      {
        $set: {
          username: editedUsername,
          displayName: "Edited Name",
          bio: "My edited bio",
        },
      }
    );

    const existing = await ensureProfile({
      ...user,
      name: "Different Authentication Name",
    });

    expect(existing._id.toString()).toBe(original._id.toString());
    expect(existing.username).toBe(editedUsername);
    expect(existing.displayName).toBe("Edited Name");
    expect(existing.bio).toBe("My edited bio");
    expect(await Profile.countDocuments({
      userId: new mongoose.Types.ObjectId(user.id),
    })).toBe(1);
  });

  it("concurrent requests create only one profile per user", async () => {
    const user = await createUser();

    const profiles = await Promise.all([
      ensureProfile(user),
      ensureProfile(user),
      ensureProfile(user),
    ]);

    expect(new Set(
      profiles.map((profile) => profile._id.toString())
    ).size).toBe(1);

    expect(await Profile.countDocuments({
      userId: new mongoose.Types.ObjectId(user.id),
    })).toBe(1);
  });

});