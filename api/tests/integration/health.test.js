import assert from "node:assert/strict";
import { beforeAll, afterAll, describe, it } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import app from "../../app.js";
import { authMongoClient } from "../../auth.js";

beforeAll(async () => {
  assert.equal(
    new URL(process.env.MONGODB_URI).pathname,
    "/echosystem_test",
    "Tests must use the test database"
  );

  await mongoose.connect(process.env.MONGODB_URI);
});

afterAll(async () => {
  await mongoose.disconnect();
  await authMongoClient.close();
});

describe("Health endpoint", () => {
  it("reports a connected database", async () => {
    const response = await request(app).get("/health");

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, {
      status: "ok",
      database: "connected",
    });
  });
});