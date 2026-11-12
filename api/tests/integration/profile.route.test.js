import assert from "node:assert/strict";
import {
    beforeAll,
    afterAll,
    describe,
    it,
    onTestFinished,
} from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import { ObjectId } from "mongodb";
import app from "../../app.js";
import { authMongoClient } from "../../auth.js";
import {
    registerTestUser,
    verifyTestUser,
    loginTestUser,
    cleanupTestUser,
} from "../helpers/auth.js";
import { randomUUID } from "node:crypto";

beforeAll(async () => {
    await authMongoClient.connect();
    await mongoose.connect(process.env.MONGODB_URI);

    assert.equal(mongoose.connection.name, "echosystem_test");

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

describe("Profile endpoints", () => {
    describe("Authentication", () => {
        it("rejects unauthenticated profile creation", async () => {
            const response = await request(app)
                .post("/api/profile")
                .send({
                    username: "unauthenticated_test",
                    displayName: "Unauthenticated Test",
                });

            assert.equal(response.status, 401);
            assert.equal(response.body.error, "Unauthorized");
        });

        it("rejects unauthenticated profile updates", async () => {
            const response = await request(app)
                .patch("/api/profile/me")
                .send({ username: "unauthenticated_test" });

            assert.equal(response.status, 401);
            assert.equal(response.body.error, "Unauthorized");
        });
    });
    describe("Retrieval", () => {
        it("returns the automatically created profile", async (t) => {
            const database = authMongoClient.db();
            const account = await registerTestUser(app);

            t.onTestFinished(async () => {
                await cleanupTestUser(database, account.email);
            });

            await verifyTestUser(app, account.email);

            const { cookie } = await loginTestUser(app, account);

            const response = await request(app)
                .get("/api/profile/me")
                .set("Cookie", cookie);

            assert.equal(response.status, 200);
            assert.equal(response.body.profile.userId, account.user.id);
            assert.equal(response.body.profile.displayName, account.name);
            assert.match(
                response.body.profile.username,
                /^[a-z0-9_]{3,30}$/
            );
        });
    });
    describe("Updates", () => {
        it("updates profile fields while preserving IDs", async (t) => {
            const database = authMongoClient.db();
            const account = await registerTestUser(app);

            t.onTestFinished(async () => {
                await cleanupTestUser(database, account.email);
            });

            await verifyTestUser(app, account.email);

            const { cookie } = await loginTestUser(app, account);

            const initial = await request(app)
                .get("/api/profile/me")
                .set("Cookie", cookie);

            assert.equal(initial.status, 200);

            const changes = {
                displayName: "Updated Music Fan",
                bio: "Discovering new music.",
                avatarUrl: "https://example.com/avatar.png",
                favoriteGenres: ["Jazz", "Latin Rock"],
            };

            const updated = await request(app)
                .patch("/api/profile/me")
                .set("Origin", process.env.WEB_ORIGIN)
                .set("Cookie", cookie)
                .send(changes);

            assert.equal(updated.status, 200);

            const retrieved = await request(app)
                .get("/api/profile/me")
                .set("Cookie", cookie);

            assert.equal(retrieved.status, 200);

            for (const response of [updated, retrieved]) {
                assert.equal(
                    response.body.profile._id,
                    initial.body.profile._id
                );
                assert.equal(response.body.profile.userId, account.user.id);

                for (const [field, value] of Object.entries(changes)) {
                    assert.deepEqual(response.body.profile[field], value);
                }
            }
        });

        it("clears optional profile fields", async (t) => {
            const database = authMongoClient.db();
            const account = await registerTestUser(app);

            t.onTestFinished(async () => {
                await cleanupTestUser(database, account.email);
            });

            await verifyTestUser(app, account.email);

            const { cookie } = await loginTestUser(app, account);

            const populated = await request(app)
                .patch("/api/profile/me")
                .set("Origin", process.env.WEB_ORIGIN)
                .set("Cookie", cookie)
                .send({
                    bio: "Discovering new music.",
                    avatarUrl: "https://example.com/avatar.png",
                    favoriteGenres: ["Jazz"],
                });

            assert.equal(populated.status, 200);

            const cleared = await request(app)
                .patch("/api/profile/me")
                .set("Origin", process.env.WEB_ORIGIN)
                .set("Cookie", cookie)
                .send({
                    bio: "",
                    avatarUrl: "",
                    favoriteGenres: [],
                });

            assert.equal(cleared.status, 200);

            const retrieved = await request(app)
                .get("/api/profile/me")
                .set("Cookie", cookie);

            assert.equal(retrieved.status, 200);
            assert.equal(retrieved.body.profile.bio, "");
            assert.equal(retrieved.body.profile.avatarUrl, "");
            assert.deepEqual(retrieved.body.profile.favoriteGenres, []);
            assert.equal(
                retrieved.body.profile._id,
                populated.body.profile._id
            );
            assert.equal(retrieved.body.profile.userId, account.user.id);
        });
        it("rejects a username belonging to another profile", async (t) => {
            const database = authMongoClient.db();
            const accounts = [];

            t.onTestFinished(async () => {
                for (const account of accounts) {
                    await cleanupTestUser(database, account.email);
                }
            });

            const first = await registerTestUser(app);
            accounts.push(first);

            const second = await registerTestUser(app);
            accounts.push(second);

            await verifyTestUser(app, first.email);

            const { cookie } = await loginTestUser(app, first);

            const otherProfile = await database.collection("profiles").findOne({
                userId: new ObjectId(second.user.id),
            });

            assert.ok(otherProfile);

            const initial = await request(app)
                .get("/api/profile/me")
                .set("Cookie", cookie);

            assert.equal(initial.status, 200);

            const response = await request(app)
                .patch("/api/profile/me")
                .set("Origin", process.env.WEB_ORIGIN)
                .set("Cookie", cookie)
                .send({ username: otherProfile.username });

            assert.equal(response.status, 409);

            const retrieved = await request(app)
                .get("/api/profile/me")
                .set("Cookie", cookie);

            assert.equal(retrieved.status, 200);
            assert.deepEqual(retrieved.body.profile, initial.body.profile);
        });
        it("preserves a changed username across logins", async (t) => {
            const database = authMongoClient.db();
            const account = await registerTestUser(app);

            t.onTestFinished(async () => {
                await cleanupTestUser(database, account.email);
            });

            await verifyTestUser(app, account.email);

            const { cookie } = await loginTestUser(app, account);

            const initial = await request(app)
                .get("/api/profile/me")
                .set("Cookie", cookie);

            assert.equal(initial.status, 200);

            const username = `fan_${randomUUID().replaceAll("-", "").slice(0, 20)}`;

            const updated = await request(app)
                .patch("/api/profile/me")
                .set("Origin", process.env.WEB_ORIGIN)
                .set("Cookie", cookie)
                .send({ username });

            assert.equal(updated.status, 200);
            assert.equal(updated.body.profile.username, username);

            const nextLogin = await loginTestUser(app, account);

            const retrieved = await request(app)
                .get("/api/profile/me")
                .set("Cookie", nextLogin.cookie);

            assert.equal(retrieved.status, 200);
            assert.equal(retrieved.body.profile.username, username);
            assert.equal(
                retrieved.body.profile._id,
                initial.body.profile._id
            );
            assert.equal(retrieved.body.profile.userId, account.user.id);

            assert.equal(
                await database.collection("profiles").countDocuments({
                    userId: new ObjectId(account.user.id),
                }),
                1
            );
        });
    });
    describe("Validation", () => {
        it.each([
            ["an empty update", {}],
            ["a short username", { username: "ab" }],
            ["invalid username characters", { username: "invalid name!" }],
            ["a blank display name", { displayName: "   " }],
            ["a long display name", { displayName: "a".repeat(81) }],
            ["a long bio", { bio: "a".repeat(501) }],
            ["a null bio", { bio: null }],
            ["an invalid avatar URL", { avatarUrl: "not-a-url" }],
            ["a JavaScript URL", { avatarUrl: "javascript:alert(1)" }],
            [
                "credentials in the avatar URL",
                { avatarUrl: "https://user:password@example.com/avatar.png" },
            ],
            ["duplicate genres", { favoriteGenres: ["Jazz", " jazz "] }],
            ["a blank genre", { favoriteGenres: [""] }],
            ["a non-string genre", { favoriteGenres: [123] }],
            [
                "too many genres",
                {
                    favoriteGenres: Array.from(
                        { length: 11 },
                        (_, index) => `Genre ${index}`
                    ),
                },
            ],
        ])("rejects %s without changing the profile", async (_label, body) => {
            const database = authMongoClient.db();
            const account = await registerTestUser(app);

            onTestFinished(async () => {
                await cleanupTestUser(database, account.email);
            });

            await verifyTestUser(app, account.email);

            const { cookie } = await loginTestUser(app, account);

            const initial = await request(app)
                .get("/api/profile/me")
                .set("Cookie", cookie);

            assert.equal(initial.status, 200);

            const response = await request(app)
                .patch("/api/profile/me")
                .set("Origin", process.env.WEB_ORIGIN)
                .set("Cookie", cookie)
                .send(body);

            assert.equal(response.status, 400);

            const retrieved = await request(app)
                .get("/api/profile/me")
                .set("Cookie", cookie);

            assert.equal(retrieved.status, 200);
            assert.deepEqual(retrieved.body.profile, initial.body.profile);
        });
    });
    describe("Ownership", () => {
        it.each([
            ["userId", "000000000000000000000999"],
            ["_id", "000000000000000000000999"],
            ["createdAt", "2026-01-01T00:00:00.000Z"],
            ["updatedAt", "2026-01-01T00:00:00.000Z"],
            ["__v", 100],
        ])("rejects changes to %s", async (field, value) => {
            const database = authMongoClient.db();
            const account = await registerTestUser(app);

            onTestFinished(async () => {
                await cleanupTestUser(database, account.email);
            });

            await verifyTestUser(app, account.email);

            const { cookie } = await loginTestUser(app, account);

            const initial = await request(app)
                .get("/api/profile/me")
                .set("Cookie", cookie);

            assert.equal(initial.status, 200);

            const response = await request(app)
                .patch("/api/profile/me")
                .set("Origin", process.env.WEB_ORIGIN)
                .set("Cookie", cookie)
                .send({
                    [field]: value,
                    displayName: "Should not be saved",
                });

            assert.equal(response.status, 400);

            const retrieved = await request(app)
                .get("/api/profile/me")
                .set("Cookie", cookie);

            assert.equal(retrieved.status, 200);
            assert.deepEqual(retrieved.body.profile, initial.body.profile);
        });
    });

    describe("Legacy profile creation", () => {
        it("rejects creating a second profile for the same user", async (t) => {
            const database = authMongoClient.db();
            const account = await registerTestUser(app);

            t.onTestFinished(async () => {
                await cleanupTestUser(database, account.email);
            });

            await verifyTestUser(app, account.email);

            const { cookie } = await loginTestUser(app, account);

            const initial = await request(app)
                .get("/api/profile/me")
                .set("Cookie", cookie);

            assert.equal(initial.status, 200);

            const response = await request(app)
                .post("/api/profile")
                .set("Origin", process.env.WEB_ORIGIN)
                .set("Cookie", cookie)
                .send({
                    username: `second_${randomUUID().replaceAll("-", "").slice(0, 20)}`,
                    displayName: "Second Profile",
                });

            assert.equal(response.status, 409);

            const profiles = await database.collection("profiles")
                .find({ userId: new ObjectId(account.user.id) })
                .toArray();

            assert.equal(profiles.length, 1);
            assert.equal(
                profiles[0]._id.toString(),
                initial.body.profile._id
            );
            assert.equal(
                profiles[0].username,
                initial.body.profile.username
            );
        });
    });
    describe("Cross-user protection", () => {
        it("rejects updates targeting another user's profile", async (t) => {
            const database = authMongoClient.db();
            const accounts = [];

            t.onTestFinished(async () => {
                for (const account of accounts) {
                    await cleanupTestUser(database, account.email);
                }
            });

            const first = await registerTestUser(app);
            accounts.push(first);

            const second = await registerTestUser(app);
            accounts.push(second);

            await verifyTestUser(app, first.email);

            const { cookie } = await loginTestUser(app, first);

            const firstFilter = {
                userId: new ObjectId(first.user.id),
            };
            const secondFilter = {
                userId: new ObjectId(second.user.id),
            };

            const firstBefore = await database.collection("profiles")
                .findOne(firstFilter);
            const secondBefore = await database.collection("profiles")
                .findOne(secondFilter);

            assert.ok(firstBefore);
            assert.ok(secondBefore);

            const response = await request(app)
                .patch("/api/profile/me")
                .set("Origin", process.env.WEB_ORIGIN)
                .set("Cookie", cookie)
                .send({
                    userId: second.user.id,
                    displayName: "Unauthorized Change",
                });

            assert.equal(response.status, 400);

            const firstAfter = await database.collection("profiles")
                .findOne(firstFilter);
            const secondAfter = await database.collection("profiles")
                .findOne(secondFilter);

            assert.deepEqual(firstAfter, firstBefore);
            assert.deepEqual(secondAfter, secondBefore);
        });
    });
});