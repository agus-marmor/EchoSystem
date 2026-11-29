
import {
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import express from "express";
import request from "supertest";
import mongoose from "mongoose";

const testUsers = vi.hoisted(() => ({
  ids: {},
}));

// Mock authentication while preserving user identity.
vi.mock("../../middleware/require-session.js", () => ({
  requireSession(req, res, next) {
    const user = req.headers["x-test-user"];
    const userId = testUsers.ids[user];

    if (!userId) {
      return res.status(401).json({
        error: "Unauthorized",
      });
    }

    req.authSession = {
      user: { id: userId },
    };

    next();
  },
}));

import friendshipsRouter from "../../routes/friendships.js";
import Friendship from "../../models/friendship.js";
import Profile from "../../models/profile.js";

const app = express();

app.use(express.json());
app.use("/api/friendships", friendshipsRouter);

app.use((error, _req, res, _next) => {
  console.error(error);

  res.status(500).json({
    error: "Internal server error",
  });
});

const BASE_URL = "/api/friendships";

let profiles;

// Send a friend request.
function sendRequest(from, to) {
  return request(app)
    .post(BASE_URL)
    .set("x-test-user", from)
    .send({
      recipientId: profiles[to]._id.toString(),
    });
}

// Accept or reject a request.
function updateRequest(user, id, status) {
  return request(app)
    .patch(`${BASE_URL}/${id}`)
    .set("x-test-user", user)
    .send({ status });
}

// Cancel, remove, or clear a friendship.
function deleteRequest(user, id) {
  return request(app)
    .delete(`${BASE_URL}/${id}`)
    .set("x-test-user", user);
}

// Retrieve a friendship list.
function listFriendships(user, query = {}) {
  return request(app)
    .get(BASE_URL)
    .set("x-test-user", user)
    .query(query);
}

// Create a pending request for tests.
async function createPending(from = "alice", to = "bob") {
  const response = await sendRequest(from, to);

  expect(response.status).toBe(201);

  return response.body.friendship._id;
}

beforeAll(async () => {
  const uri = process.env.MONGODB_URI;
  const dbName = uri && new URL(uri).pathname.slice(1);

  if (dbName !== "echosystem_test") {
    throw new Error(
      "Refusing to run friendship tests outside echosystem_test"
    );
  }

  await mongoose.connect(uri);

  await Promise.all([
    Friendship.createCollection(),
    Profile.createCollection(),
  ]);

  await Promise.all([
    Friendship.createIndexes(),
    Profile.createIndexes(),
  ]);
});

beforeEach(async () => {
  testUsers.ids = {};
  profiles = {};

  for (const name of ["alice", "bob", "charlie", "david"]) {
    const userId = new mongoose.Types.ObjectId();

    testUsers.ids[name] = userId.toString();

    profiles[name] = await Profile.create({
      userId,
      username: `friend_${name}_${userId.toString().slice(-8)}`,
      displayName: name,
    });
  }

  // An authenticated user who does not have a profile.
  testUsers.ids.noProfile =
    new mongoose.Types.ObjectId().toString();
});

afterEach(async () => {
  const profileIds = Object.values(profiles).map(
    (profile) => profile._id
  );

  await Friendship.deleteMany({
    $or: [
      { requesterId: { $in: profileIds } },
      { recipientId: { $in: profileIds } },
    ],
  });

  await Profile.deleteMany({
    _id: { $in: profileIds },
  });
});

afterAll(async () => {
  await mongoose.disconnect();
});

describe("Friendship API", () => {
  it("requires authentication for every endpoint", async () => {
    const id = new mongoose.Types.ObjectId().toString();

    const responses = await Promise.all([
      request(app).post(BASE_URL).send({
        recipientId: profiles.bob._id.toString(),
      }),
      request(app).get(BASE_URL),
      request(app).patch(`${BASE_URL}/${id}`).send({
        status: "accepted",
      }),
      request(app).delete(`${BASE_URL}/${id}`),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(401);
    }
  });

  it("rejects an authenticated user without a profile", async () => {
    const response = await listFriendships("noProfile");

    expect(response.status).toBe(404);
  });

  it("creates a pending request with canonical pair fields", async () => {
    const response = await sendRequest("alice", "bob");

    expect(response.status).toBe(201);

    const friendship = response.body.friendship;

    expect(friendship.status).toBe("pending");

    expect(friendship.requesterId).toBe(
      profiles.alice._id.toString()
    );

    expect(friendship.recipientId).toBe(
      profiles.bob._id.toString()
    );

    const saved = await Friendship.findById(friendship._id);

    const expectedPair = [
      profiles.alice._id.toString(),
      profiles.bob._id.toString(),
    ].sort();

    expect(saved.pairLow.toString()).toBe(expectedPair[0]);
    expect(saved.pairHigh.toString()).toBe(expectedPair[1]);
  });

  it("lists pending requests for both participants", async () => {
    const id = await createPending();

    const outgoing = await listFriendships("alice", {
      status: "pending",
      direction: "outgoing",
    });

    const incoming = await listFriendships("bob", {
      status: "pending",
      direction: "incoming",
    });

    expect(outgoing.status).toBe(200);
    expect(incoming.status).toBe(200);

    expect(outgoing.body.total).toBe(1);
    expect(incoming.body.total).toBe(1);

    expect(outgoing.body.friendships[0]._id).toBe(id);
    expect(incoming.body.friendships[0]._id).toBe(id);

    const wrongDirection = await listFriendships("alice", {
      status: "pending",
      direction: "incoming",
    });

    expect(wrongDirection.body.total).toBe(0);
  });

  it("allows the recipient to accept a request", async () => {
    const id = await createPending();

    const response = await updateRequest(
      "bob", id, "accepted"
    );

    expect(response.status).toBe(200);
    expect(response.body.friendship.status).toBe("accepted");

    for (const user of ["alice", "bob"]) {
      const friends = await listFriendships(user, {
        status: "accepted",
      });

      expect(friends.status).toBe(200);
      expect(friends.body.total).toBe(1);
      expect(friends.body.friendships[0]._id).toBe(id);
    }

    const pending = await listFriendships("bob", {
      status: "pending",
      direction: "incoming",
    });

    expect(pending.body.total).toBe(0);
  });

  it("does not allow the requester to accept or reject", async () => {
    const id = await createPending();

    for (const status of ["accepted", "rejected"]) {
      const response = await updateRequest(
        "alice", id, status
      );

      expect(response.status).toBe(403);
    }

    const saved = await Friendship.findById(id);

    expect(saved.status).toBe("pending");
  });
  
  it("allows automatic retry after rejection", async () => {
    const oldId = await createPending();

    const rejected = await updateRequest("bob", oldId, "rejected");

    expect(rejected.status).toBe(200);

    const retried = await sendRequest("alice", "bob");

    expect(retried.status).toBe(201);
    expect(retried.body.friendship.status).toBe("pending");
    expect(retried.body.friendship._id).not.toBe(oldId);

    expect(await Friendship.findById(oldId)).toBeNull();
  });

  it("allows automatic retry in the opposite direction", async () => {
    const oldId = await createPending();

    await updateRequest("bob", oldId, "rejected");

    const retried = await sendRequest("bob", "alice");

    expect(retried.status).toBe(201);
    expect(retried.body.friendship.status).toBe("pending");

    expect(retried.body.friendship.requesterId).toBe(
      profiles.bob._id.toString(),
    );

    expect(retried.body.friendship.recipientId).toBe(
      profiles.alice._id.toString(),
    );

    expect(retried.body.friendship._id).not.toBe(oldId);
  });

  it("prevents simultaneous retries from creating duplicates", async () => {
    const oldId = await createPending();

    await updateRequest("bob", oldId, "rejected");

    const responses = await Promise.all([
      sendRequest("alice", "bob"),
      sendRequest("bob", "alice"),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);

    const saved = await Friendship.find({
      requesterId: {
        $in: [profiles.alice._id, profiles.bob._id],
      },
      recipientId: {
        $in: [profiles.alice._id, profiles.bob._id],
      },
    });

    expect(saved).toHaveLength(1);
    expect(saved[0].status).toBe("pending");
  });

  it("does not allow an old request ID to modify a retried request", async () => {
    const oldId = await createPending();

    await updateRequest("bob", oldId, "rejected");

    const retried = await sendRequest("alice", "bob");

    expect(retried.status).toBe(201);

    const stale = await updateRequest("bob", oldId, "accepted");

    expect(stale.status).toBe(404);

    const saved = await Friendship.findById(retried.body.friendship._id);

    expect(saved.status).toBe("pending");
  });

  it("does not allow deleting rejected relationships", async () => {
    const id = await createPending();

    await updateRequest("bob", id, "rejected");

    const response = await deleteRequest("alice", id);

    expect(response.status).toBe(409);

    const saved = await Friendship.findById(id);

    expect(saved.status).toBe("rejected");
  });


  it("allows the requester to cancel a pending request", async () => {
    const id = await createPending();

    const response = await deleteRequest("alice", id);

    expect(response.status).toBe(204);
    expect(await Friendship.findById(id)).toBeNull();

    const incoming = await listFriendships("bob", {
      status: "pending",
      direction: "incoming",
    });

    expect(incoming.body.total).toBe(0);
  });

  it("does not allow the recipient to cancel a pending request", async () => {
    const id = await createPending();

    const response = await deleteRequest("bob", id);

    expect(response.status).toBe(403);

    const saved = await Friendship.findById(id);

    expect(saved.status).toBe("pending");
  });

  it.each(["alice", "bob"])(
    "allows %s to remove an accepted friendship",
    async (user) => {
      const id = await createPending();

      const accepted = await updateRequest(
        "bob", id, "accepted"
      );

      expect(accepted.status).toBe(200);

      const removed = await deleteRequest(user, id);

      expect(removed.status).toBe(204);
      expect(await Friendship.findById(id)).toBeNull();

      for (const participant of ["alice", "bob"]) {
        const friends = await listFriendships(participant);

        expect(friends.body.total).toBe(0);
      }
    }
  );

  it("rejects self-requests", async () => {
    const response = await sendRequest("alice", "alice");

    expect(response.status).toBe(400);
  });

  it("rejects requests to nonexistent profiles", async () => {
    const response = await request(app)
      .post(BASE_URL)
      .set("x-test-user", "alice")
      .send({
        recipientId: new mongoose.Types.ObjectId().toString(),
      });

    expect(response.status).toBe(404);
  });

  it("rejects invalid IDs and unexpected payload fields", async () => {
    const malformed = await request(app)
      .post(BASE_URL)
      .set("x-test-user", "alice")
      .send({ recipientId: "invalid-id" });

    expect(malformed.status).toBe(400);

    const forged = await request(app)
      .post(BASE_URL)
      .set("x-test-user", "alice")
      .send({
        recipientId: profiles.bob._id.toString(),
        requesterId: profiles.charlie._id.toString(),
      });

    expect(forged.status).toBe(400);

    const id = await createPending();

    const invalidStatus = await updateRequest(
      "bob", id, "pending"
    );

    expect(invalidStatus.status).toBe(400);

    const invalidPatch = await updateRequest(
      "bob", "invalid-id", "accepted"
    );

    expect(invalidPatch.status).toBe(400);

    const invalidDelete = await deleteRequest(
      "alice", "invalid-id"
    );

    expect(invalidDelete.status).toBe(400);
  });

  it("prevents duplicate and opposite-direction requests", async () => {
    const id = await createPending();

    const duplicate = await sendRequest("alice", "bob");
    const reversed = await sendRequest("bob", "alice");

    expect(duplicate.status).toBe(409);
    expect(reversed.status).toBe(409);

    const saved = await Friendship.findById(id);

    // Reverse requests never automatically accept.
    expect(saved.status).toBe("pending");
  });

  it("does not allow unrelated users to modify or view relationships", async () => {
    const id = await createPending();

    const patched = await updateRequest(
      "charlie", id, "accepted"
    );

    const removed = await deleteRequest("charlie", id);

    expect(patched.status).toBe(404);
    expect(removed.status).toBe(404);

    for (const direction of ["incoming", "outgoing"]) {
      const list = await listFriendships("charlie", {
        status: "pending",
        direction,
      });

      expect(list.body.total).toBe(0);
    }

    await updateRequest("bob", id, "accepted");

    const friends = await listFriendships("charlie");

    expect(friends.body.total).toBe(0);
  });

  it("prevents invalid transitions from accepted friendships", async () => {
    const id = await createPending();

    const accepted = await updateRequest(
      "bob", id, "accepted"
    );

    expect(accepted.status).toBe(200);

    const rejected = await updateRequest(
      "bob", id, "rejected"
    );

    const repeated = await updateRequest(
      "bob", id, "accepted"
    );

    expect(rejected.status).toBe(409);
    expect(repeated.status).toBe(409);

    const saved = await Friendship.findById(id);

    expect(saved.status).toBe("accepted");
  });

  it("returns public profile information only", async () => {
    const response = await sendRequest("alice", "bob");

    expect(response.status).toBe(201);

    const friendship = response.body.friendship;

    const allowedFields = [
      "_id",
      "username",
      "displayName",
      "avatarUrl",
    ];

    for (const profile of [
      friendship.requester,
      friendship.recipient,
    ]) {
      expect(profile._id).toBeDefined();
      expect(profile.username).toBeDefined();
      expect(profile.displayName).toBeDefined();

      expect(
        Object.keys(profile).every(
          (key) => allowedFields.includes(key)
        )
      ).toBe(true);

      expect(profile.userId).toBeUndefined();
      expect(profile.email).toBeUndefined();
      expect(profile.password).toBeUndefined();
      expect(profile.token).toBeUndefined();
    }

    expect(friendship.pairLow).toBeUndefined();
    expect(friendship.pairHigh).toBeUndefined();
  });

  it("supports pagination without duplicating results", async () => {
    await createPending("alice", "bob");
    await createPending("alice", "charlie");
    await createPending("alice", "david");

    const first = await listFriendships("alice", {
      status: "pending",
      direction: "outgoing",
      page: 1,
      limit: 2,
    });

    const second = await listFriendships("alice", {
      status: "pending",
      direction: "outgoing",
      page: 2,
      limit: 2,
    });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);

    expect(first.body.friendships).toHaveLength(2);
    expect(second.body.friendships).toHaveLength(1);

    expect(first.body.total).toBe(3);
    expect(second.body.total).toBe(3);

    expect(first.body.page).toBe(1);
    expect(first.body.pageSize).toBe(2);

    expect(first.body.hasMore).toBe(true);
    expect(second.body.hasMore).toBe(false);

    const ids = [
      ...first.body.friendships,
      ...second.body.friendships,
    ].map((friendship) => friendship._id);

    expect(new Set(ids).size).toBe(3);
  });

  it("rejects invalid pagination and filter parameters", async () => {
    const invalidQueries = [
      { page: 0 },
      { page: 1001 },
      { limit: 26 },
      { limit: 0 },
      { page: 1.5 },
      { status: "unknown" },
      { status: "pending" },
      { status: "pending", direction: "invalid" },
      { status: "accepted", direction: "incoming" },
      { profileId: profiles.bob._id.toString() },
    ];

    for (const query of invalidQueries) {
      const response = await listFriendships(
        "alice", query
      );

      expect(response.status).toBe(400);
    }
  });

  it("prevents simultaneous opposite-direction requests", async () => {
    const responses = await Promise.all([
      sendRequest("alice", "bob"),
      sendRequest("bob", "alice"),
    ]);

    expect(
      responses.map((response) => response.status).sort()
    ).toEqual([201, 409]);

    const saved = await Friendship.find({
      requesterId: {
        $in: [profiles.alice._id, profiles.bob._id],
      },
      recipientId: {
        $in: [profiles.alice._id, profiles.bob._id],
      },
    });

    expect(saved).toHaveLength(1);
    expect(saved[0].status).toBe("pending");
  });

  it("allows only one concurrent accept/reject transition", async () => {
    const id = await createPending();

    const responses = await Promise.all([
      updateRequest("bob", id, "accepted"),
      updateRequest("bob", id, "rejected"),
    ]);

    expect(
      responses.map((response) => response.status).sort()
    ).toEqual([200, 409]);

    const winner = responses.find(
      (response) => response.status === 200
    );

    const saved = await Friendship.findById(id);

    expect(saved.status).toBe(
      winner.body.friendship.status
    );
  });

  it("keeps a valid final state when acceptance races cancellation", async () => {
    const id = await createPending();

    const [accepted, cancelled] = await Promise.all([
      updateRequest("bob", id, "accepted"),
      deleteRequest("alice", id),
    ]);

    const saved = await Friendship.findById(id);

    if (cancelled.status === 204) {
      expect(saved).toBeNull();

      // Acceptance either happened first or found no request.
      expect([200, 404]).toContain(accepted.status);
    } else {
      expect(cancelled.status).toBe(409);
      expect(accepted.status).toBe(200);
      expect(saved.status).toBe("accepted");
    }
  });
});
