import express from "express";
import { Decimal128, ObjectId } from "mongodb";
import request from "supertest";
import { expect, it, vi } from "vitest";
import Review from "../../models/review.js";
import Song from "../../models/song.js";
import musicDiscoveryRouter from "../../routes/music-discovery.js";

it("returns rounded ratings when MongoDB returns a Decimal128 average", async () => {
  const songId = new ObjectId();
  const find = vi.spyOn(Song, "find").mockReturnValue({
    select: () => ({
      lean: async () => [{ _id: songId, providerTrackId: "12345" }],
    }),
  });
  const aggregate = vi.spyOn(Review, "aggregate").mockResolvedValue([
    { _id: songId, average: Decimal128.fromString("4.375"), count: 2 },
  ]);

  try {
    const app = express();
    app.use("/api/music", musicDiscoveryRouter);

    const response = await request(app)
      .get("/api/music/ratings")
      .query({ trackIds: "12345,67890" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ratings: {
        "12345": { count: 2, average: 4.38, score: 88 },
        "67890": { count: 0, average: null, score: null },
      },
    });
  } finally {
    find.mockRestore();
    aggregate.mockRestore();
  }
});
