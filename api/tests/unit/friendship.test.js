import { describe, expect, it } from "vitest";
import mongoose from "mongoose";
import Friendship from "../../models/friendship.js";

const lowId = new mongoose.Types.ObjectId("000000000000000000000101");
const highId = new mongoose.Types.ObjectId("000000000000000000000102");

describe("Friendship model", () => {
  describe("Canonical pairs", () => {
    it.each([
      [lowId, highId],
      [highId, lowId],
    ])("derives the same pair for direction %s → %s", async (
      requesterId,
      recipientId
    ) => {
      const friendship = new Friendship({
        requesterId,
        recipientId,
      });

      await friendship.validate();

      expect(friendship.pairLow.toHexString()).toBe(lowId.toHexString());
      expect(friendship.pairHigh.toHexString()).toBe(highId.toHexString());
      expect(friendship.status).toBe("pending");
    });
  });

  describe("Validation", () => {
    it("rejects a friend request to the same profile", async () => {
      const friendship = new Friendship({
        requesterId: lowId,
        recipientId: lowId,
      });

      await expect(friendship.validate()).rejects.toMatchObject({
        errors: {
          recipientId: {
            message: "A profile cannot send itself a friend request.",
          },
        },
      });
    });
  });
});