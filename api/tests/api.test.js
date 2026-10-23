import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import mongoose from "mongoose";
import request from "supertest";

import app from "../app.js";
import { authMongoClient } from "../auth.js";

before(async () => {
  await authMongoClient.connect();
  await mongoose.connect(process.env.MONGODB_URI);

  assert.equal(
    mongoose.connection.name,
    "echosystem_test",
    "Tests must use the test database"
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