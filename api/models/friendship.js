import mongoose from "mongoose";

const friendshipSchema = new mongoose.Schema(
  {
    requesterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Profile",
      required: true,
      immutable: true,
    },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Profile",
      required: true,
      immutable: true,
    },
    pairLow: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Profile",
      required: true,
      immutable: true,
    },
    pairHigh: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Profile",
      required: true,
      immutable: true,
    },
    status: {
      type: String,
      enum: ["pending", "accepted", "rejected"],
      default: "pending",
      required: true,
    },
  },
  {
    collection: "friendships",
    timestamps: true,
    autoCreate: false,
    autoIndex: false,
  }
);

friendshipSchema.pre("validate", function () {
  if (!this.requesterId || !this.recipientId) {
    return;
  }

  if (this.requesterId.equals(this.recipientId)) {
    this.invalidate(
      "recipientId",
      "A profile cannot send itself a friend request."
    );
    return;
  }

  // Derive the canonical pair when creating a friendship.
  if (this.isNew) {
    const [pairLow, pairHigh] = [
      this.requesterId,
      this.recipientId,
    ].sort((a, b) =>
      a.toHexString().localeCompare(b.toHexString())
    );

    this.pairLow = pairLow;
    this.pairHigh = pairHigh;
  }
});

// A sorted pair gives both request directions the same unique key.
friendshipSchema.index(
  { pairLow: 1, pairHigh: 1 },
  { unique: true, name: "unique_friendship_pair" }
);

friendshipSchema.index(
  { requesterId: 1, status: 1 },
  { name: "outgoing_friendships" }
);

friendshipSchema.index(
  { recipientId: 1, status: 1 },
  { name: "incoming_friendships" }
);

export default mongoose.model("Friendship", friendshipSchema);