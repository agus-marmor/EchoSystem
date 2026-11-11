import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { deleteAccountData } from "../../services/delete-account-data.js";
import { updateReviewLike } from "../../services/review-likes.js";
import { AccountUnavailableError } from "../../services/account-write-guard.js";
import Review from "../../models/review.js";
import { ensureProfile } from "../../services/ensure-profile.js";
import { createAuthSessionDatabase } from "../../services/auth-session-database.js";
const fixtures = [];
let db;

async function insert(collection, fields, shouldDelete = true) {
  const document = { _id: new mongoose.Types.ObjectId(), ...fields };
  fixtures.push({ collection, document, shouldDelete });
  await db.collection(collection).insertOne(document);
  return document._id;
}

async function snapshot() {
  const documents = [];
  for (const { collection, document } of fixtures) {
    documents.push(await db.collection(collection).findOne({ _id: document._id }));
  }
  return documents;
}

async function seedUser() {
  const now = new Date();
  const userId = await insert("user", { email: `${randomUUID()}@example.invalid` });
  await insert("session", { userId, token: randomUUID(), expiresAt: new Date(Date.now() + 60000) });
  await insert("account", { userId, providerId: "credential", accountId: userId.toHexString() });
  const profileId = await insert("profiles", {
    userId,
    username: `delete_${randomUUID().slice(0, 8)}`,
    displayName: "Deleting Listener",
    createdAt: now,
    updatedAt: now,
  });
  return { userId, profileId };
}

beforeAll(async () => {
  if (process.env.NODE_ENV !== "test" ||
    process.env.MONGODB_URI !== "mongodb://mongo:27017/echosystem_test") {
    throw new Error("Account deletion tests require the isolated test database");
  }
  await mongoose.connect(process.env.MONGODB_URI);
  db = mongoose.connection.db;
});

afterEach(async () => {
  vi.restoreAllMocks();
  for (const { collection, document } of fixtures.splice(0)) {
    await db.collection(collection).deleteOne({ _id: document._id });
  }
});

afterAll(async () => {
  await mongoose.disconnect();
});

describe("Account data deletion", () => {
  it("anonymizes authored reviews and removes only the departing profile’s interactions and account data", async () => {
    const { userId, profileId } = await seedUser();
    const now = new Date();
    const timestamps = { createdAt: now, updatedAt: now };

    async function otherProfile() {
      const otherUserId = await insert("user", { email: `${randomUUID()}@example.invalid` }, false);
      return insert("profiles", {
        userId: otherUserId,
        username: `other_${randomUUID().slice(0, 8)}`,
        displayName: "Other Listener",
        ...timestamps,
      }, false);
    }

    const other = await otherProfile();
    const third = await otherProfile();

    for (const [requesterId, recipientId] of [[profileId, other], [third, profileId], [other, third]]) {
      const [pairLow, pairHigh] = [requesterId, recipientId].sort(
        (a, b) => a.toHexString().localeCompare(b.toHexString())
      );
      await insert("friendships", {
        requesterId, recipientId, pairLow, pairHigh, status: "accepted", ...timestamps,
      }, requesterId.equals(profileId) || recipientId.equals(profileId));
    }

    const songId = await insert("songs", {
      provider: "deezer",
      providerTrackId: new mongoose.Types.ObjectId().toHexString().split("").map(
        (digit) => parseInt(digit, 16).toString().padStart(2, "0")
      ).join(""),
      title: "Test Song",
      artist: { providerArtistId: "1", name: "Test Artist" },
      release: { providerReleaseId: "1", title: "Test Release" },
      durationSeconds: 120,
      explicit: false,
      externalUrl: "https://www.deezer.com/track/1",
      metadataFetchedAt: now,
      ...timestamps,
    }, false);

    const ownReview = await insert("reviews", {
      profileId, songId, rating: 4, text: "Own review", ...timestamps,
    }, false);
    const otherReview = await insert("reviews", {
      profileId: other, songId, rating: 5, text: "Other review", ...timestamps,
    }, false);

    for (const [reviewId, authorId, shouldDelete] of [
      [ownReview, other, false],
      [ownReview, profileId, true],
      [otherReview, profileId, true],
      [otherReview, third, false],
    ]) {
      await insert("reviewLikes", { reviewId, profileId: authorId, createdAt: now }, shouldDelete);
      await insert("reviewComments", {
        reviewId, profileId: authorId, text: "Test comment", ...timestamps,
      }, shouldDelete);
    }

    const before = await snapshot();
    await expect(deleteAccountData(userId.toHexString())).resolves.toBe(true);
    expect(await snapshot()).toEqual(
      before.map((document, index) => {
        if (document._id.equals(ownReview)) {
          return { ...document, profileId: null };
        }
        return fixtures[index].shouldDelete ? null : document;
      })
    );
    await expect(
      updateReviewLike({
        userId: userId.toHexString(),
        profileId,
        reviewId: otherReview,
        liked: true,
      })
    ).rejects.toBeInstanceOf(AccountUnavailableError);

    expect(await db.collection("reviewLikes").findOne({
      reviewId: otherReview,
      profileId,
    })).toBeNull();
    await expect(deleteAccountData(userId)).resolves.toBe(false);
  });

  it("deletes auth records when the account has no profile", async () => {
    const { userId, profileId } = await seedUser();
    await db.collection("profiles").deleteOne({ _id: profileId });
    await expect(deleteAccountData(userId)).resolves.toBe(true);
    expect(await snapshot()).toEqual(fixtures.map(() => null));
  });

  it("rolls back earlier deletes when account cleanup fails", async () => {
    const { userId } = await seedUser();
    const before = await snapshot();
    const collection = db.collection.bind(db);
    const accounts = collection("account");
    vi.spyOn(accounts, "deleteMany").mockRejectedValueOnce(new Error("Injected cleanup failure"));
    const collectionSpy = vi.spyOn(db, "collection").mockImplementation(
      (name, options) => name === "account" ? accounts : collection(name, options)
    );

    try {
      await expect(deleteAccountData(userId)).rejects.toThrow("Injected cleanup failure");
    } finally {
      collectionSpy.mockRestore();
    }

    expect(await snapshot()).toEqual(before);
    await expect(deleteAccountData(userId)).resolves.toBe(true);
  });

  it("removes a like that commits while the liking account is being deleted", async () => {
    const actor = await seedUser();
    const author = await seedUser();
    const now = new Date();

    const songId = await insert("songs", {
      provider: "deezer",
      providerTrackId: BigInt(`0x${new mongoose.Types.ObjectId().toHexString()}`).toString(),
      title: "Account Deletion Race",
      artist: { providerArtistId: "1", name: "Test Artist" },
      release: { providerReleaseId: "1", title: "Test Release" },
      durationSeconds: 120,
      explicit: false,
      externalUrl: "https://www.deezer.com/track/1",
      metadataFetchedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    const reviewId = await insert("reviews", {
      profileId: author.profileId,
      songId,
      rating: 4,
      text: "A review by another account.",
      createdAt: now,
      updatedAt: now,
    });

    const likeReachedReview = Promise.withResolvers();
    const releaseLike = Promise.withResolvers();
    const deletionAttempted = Promise.withResolvers();

    // The like service reaches this write after acquiring the account guard.
    const updateReview = Review.updateOne.bind(Review);
    const reviewSpy = vi.spyOn(Review, "updateOne").mockImplementationOnce(
      async (...args) => {
        likeReachedReview.resolve();
        await releaseLike.promise;
        return updateReview(...args);
      }
    );

    const getCollection = db.collection.bind(db);
    const users = getCollection("user");
    const deleteUser = users.deleteOne.bind(users);

    const userSpy = vi.spyOn(users, "deleteOne").mockImplementation(
      (filter, options) => {
        const pendingDelete = deleteUser(filter, options);
        if (filter._id.equals(actor.userId)) {
          deletionAttempted.resolve();
        }
        return pendingDelete;
      }
    );

    const collectionSpy = vi.spyOn(db, "collection").mockImplementation(
      (name, options) => name === "user" ? users : getCollection(name, options)
    );

    const like = updateReviewLike({
      userId: actor.userId.toHexString(),
      profileId: actor.profileId,
      reviewId,
      liked: true,
    });
    let deletion;

    try {
      await Promise.race([
        likeReachedReview.promise,
        like.then(() => {
          throw new Error("Like finished before reaching the paused review write");
        }),
      ]);

      deletion = deleteAccountData(actor.userId);
      await Promise.race([
        deletionAttempted.promise,
        deletion.then(() => {
          throw new Error("Deletion finished before attempting the account write");
        }),
      ]);

      releaseLike.resolve();
      const [likeResult, deleted] = await Promise.all([like, deletion]);

      expect(likeResult).toEqual({ count: 1, likedByMe: true });
      expect(deleted).toBe(true);
      expect(await db.collection("reviews").findOne({ _id: reviewId })).not.toBeNull();
      expect(await db.collection("reviewLikes").findOne({
        reviewId,
        profileId: actor.profileId,
      })).toBeNull();
    } finally {
      releaseLike.resolve();
      await Promise.allSettled([like, deletion]);
      collectionSpy.mockRestore();
      userSpy.mockRestore();
      reviewSpy.mockRestore();
    }
  });
  it("does not recreate a profile from stale authentication data", async () => {
    const { userId } = await seedUser();
    const user = await db.collection("user").findOne({ _id: userId });

    await expect(deleteAccountData(userId)).resolves.toBe(true);

    await expect(
      ensureProfile({
        id: userId.toHexString(),
        email: user.email,
        name: "Deleting Listener",
      })
    ).rejects.toBeInstanceOf(AccountUnavailableError);

    expect(await db.collection("profiles").findOne({ userId })).toBeNull();
  });
  it("rejects a session insert after its user has been deleted", async () => {
    const { userId } = await seedUser();
    const token = randomUUID();

    await expect(deleteAccountData(userId)).resolves.toBe(true);

    const authDb = createAuthSessionDatabase(mongoose.connection.getClient());
    const now = new Date();

    await expect(
      authDb.collection("session").insertOne({
        userId,
        token,
        createdAt: now,
        updatedAt: now,
        expiresAt: new Date(now.getTime() + 60_000),
      })
    ).rejects.toBeInstanceOf(AccountUnavailableError);

    expect(await db.collection("session").findOne({ token })).toBeNull();
  });
  it("rejects an account link after its user has been deleted", async () => {
    const { userId } = await seedUser();
    const accountId = randomUUID();
    const now = new Date();

    await expect(deleteAccountData(userId)).resolves.toBe(true);

    const authDb = createAuthSessionDatabase(mongoose.connection.getClient());

    await expect(
      authDb.collection("account").insertOne({
        userId,
        providerId: "google",
        accountId,
        createdAt: now,
        updatedAt: now,
      })
    ).rejects.toBeInstanceOf(AccountUnavailableError);

    expect(await db.collection("account").findOne({
      providerId: "google",
      accountId,
    })).toBeNull();
  });
});
