
import { Router } from "express";
import mongoose from "mongoose";
import Friendship from "../models/friendship.js";
import Profile from "../models/profile.js";
import { requireSession } from "../middleware/require-session.js";

const router = Router();

const PUBLIC_PROFILE_FIELDS = "_id username displayName avatarUrl";

const FRIENDSHIP_FIELDS =
  "_id requesterId recipientId status createdAt updatedAt";

// All friendship endpoints require authentication.
router.use(requireSession);

// Validate MongoDB ObjectId strings.
function isValidId(value) {
  return (
    typeof value === "string" &&
    /^[a-fA-F0-9]{24}$/.test(value)
  );
}

// Check that the body contains exactly one expected field.
function hasOnlyField(body, field) {
  return (
    body !== null &&
    typeof body === "object" &&
    !Array.isArray(body) &&
    Object.keys(body).length === 1 &&
    Object.hasOwn(body, field)
  );
}

// Validate pagination parameters.
function isPositiveInteger(value) {
  return (
    typeof value === "string" &&
    /^[1-9]\d*$/.test(value)
  );
}

// Resolve the acting profile from the authenticated user.
router.use(async (req, res, next) => {
  try {
    const userId = req.authSession?.user?.id;

    if (!isValidId(userId)) {
      return res.status(401).json({
        error: "Unauthorized",
      });
    }

    const profile = await Profile.findOne({
      userId: new mongoose.Types.ObjectId(userId),
    })
      .select("_id")
      .lean();

    if (!profile) {
      return res.status(404).json({
        error: "Profile not found",
      });
    }

    req.profileId = profile._id;

    next();
  } catch (error) {
    next(error);
  }
});

// Match friendships involving the authenticated profile.
function participantFilter(profileId) {
  return {
    $or: [
      { requesterId: profileId },
      { recipientId: profileId },
    ],
  };
}

// Return only public information about both participants.
// Fetch profiles in one query instead of one query per friendship.
async function serializeFriendships(friendships) {
  const profileIds = [
    ...new Set(
      friendships.flatMap((friendship) => [
        friendship.requesterId.toString(),
        friendship.recipientId.toString(),
      ])
    ),
  ];

  const profiles = await Profile.find({
    _id: { $in: profileIds },
  })
    .select(PUBLIC_PROFILE_FIELDS)
    .lean();

  const profilesById = new Map(
    profiles.map((profile) => [
      profile._id.toString(),
      profile,
    ])
  );

  return friendships.map((friendship) => ({
    _id: friendship._id,
    requesterId: friendship.requesterId,
    recipientId: friendship.recipientId,
    status: friendship.status,
    createdAt: friendship.createdAt,
    updatedAt: friendship.updatedAt,

    requester:
      profilesById.get(
        friendship.requesterId.toString()
      ) ?? null,

    recipient:
      profilesById.get(
        friendship.recipientId.toString()
      ) ?? null,
  }));
}

// POST /api/friendships
// Send a friend request.

router.post("/", async (req, res, next) => {
  try {
    const body = req.body;

    if (
      !hasOnlyField(body, "recipientId") ||
      !isValidId(body.recipientId)
    ) {
      return res.status(400).json({
        error: "Provide a valid recipientId",
      });
    }

    const requesterId = req.profileId;

    const recipientId =
      new mongoose.Types.ObjectId(body.recipientId);

    if (requesterId.equals(recipientId)) {
      return res.status(400).json({
        error: "Cannot send a friend request to yourself",
      });
    }

    const recipientExists = await Profile.exists({
      _id: recipientId,
    });

    if (!recipientExists) {
      return res.status(404).json({
        error: "Recipient profile not found",
      });
    }

    const [pairLow, pairHigh] = [
      requesterId,
      recipientId,
    ].sort((a, b) =>
      a.toHexString().localeCompare(b.toHexString())
    );

    const friendship =
      await mongoose.connection.transaction(
        async (session) => {
          const existing = await Friendship.findOne({
            pairLow,
            pairHigh,
          }).session(session);

          if (existing) {
            if (existing.status !== "rejected") {
              return null;
            }

            // Remove the rejected relationship.
            const deleted = await Friendship.deleteOne(
              {
                _id: existing._id,
                status: "rejected",
              },
              { session }
            );

            if (deleted.deletedCount !== 1) {
              return null;
            }
          }

          // Create a fresh pending request.
          const [created] = await Friendship.create(
            [
              {
                requesterId,
                recipientId,
                status: "pending",
              },
            ],
            { session }
          );

          return created;
        }
      );

    if (!friendship) {
      return res.status(409).json({
        error: "A relationship already exists between these profiles",
      });
    }

    const [result] = await serializeFriendships([
      friendship,
    ]);

    return res.status(201).json({
      friendship: result,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        error: "A relationship already exists between these profiles",
      });
    }

    next(error);
  }
});


// GET /api/friendships
// List friends or incoming/outgoing requests.
router.get("/", async (req, res, next) => {
  try {
    const {
      status = "accepted",
      direction,
      page: pageValue = "1",
      limit: limitValue = "10",
    } = req.query;

    const allowedParameters = [
      "status",
      "direction",
      "page",
      "limit",
    ];

    if (
      Object.keys(req.query).some(
        (key) => !allowedParameters.includes(key)
      ) ||
      !["pending", "accepted", "rejected"].includes(status) ||
      !isPositiveInteger(pageValue) ||
      !isPositiveInteger(limitValue)
    ) {
      return res.status(400).json({
        error: "Invalid friendship query",
      });
    }

    if (
      status === "pending" &&
      !["incoming", "outgoing"].includes(direction)
    ) {
      return res.status(400).json({
        error:
          "Pending requests require incoming or outgoing direction",
      });
    }

    if (
      status !== "pending" &&
      direction !== undefined
    ) {
      return res.status(400).json({
        error: "Direction is only supported for pending requests",
      });
    }

    const page = Number(pageValue);
    const limit = Number(limitValue);

    if (page > 1000 || limit > 25) {
      return res.status(400).json({
        error: "Page must be 1-1000 and limit must be 1-25",
      });
    }

    let filter = { status };

    if (status === "pending") {
      if (direction === "incoming") {
        filter.recipientId = req.profileId;
      } else {
        filter.requesterId = req.profileId;
      }
    } else {
      filter = {
        ...filter,
        ...participantFilter(req.profileId),
      };
    }

    const [friendships, total] = await Promise.all([
      Friendship.find(filter)
        .select(FRIENDSHIP_FIELDS)
        .sort({ updatedAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Friendship.countDocuments(filter),
    ]);

    const results = await serializeFriendships(
      friendships
    );

    return res.status(200).json({
      friendships: results,
      page,
      pageSize: limit,
      total,
      hasMore: page * limit < total,
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/friendships/:friendshipId
// Accept or reject a pending request.
// Only the recipient can perform this action.
router.patch("/:friendshipId", async (req, res, next) => {
  try {
    const { friendshipId } = req.params;
    const body = req.body;

    if (!isValidId(friendshipId)) {
      return res.status(400).json({
        error: "Invalid friendship ID",
      });
    }

    if (
      !hasOnlyField(body, "status") ||
      !["accepted", "rejected"].includes(body.status)
    ) {
      return res.status(400).json({
        error: "Status must be accepted or rejected",
      });
    }

    // Atomic conditional update:
    // The relationship must still be pending,
    // and the acting profile must be its recipient.
    const friendship = await Friendship.findOneAndUpdate(
      {
        _id: friendshipId,
        recipientId: req.profileId,
        status: "pending",
      },
      {
        $set: { status: body.status },
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    )
      .select(FRIENDSHIP_FIELDS)
      .lean();

    if (!friendship) {
      // This lookup is only for classifying the error.
      // It does not authorize a subsequent update.
      const existing = await Friendship.findOne({
        _id: friendshipId,
        ...participantFilter(req.profileId),
      })
        .select("recipientId status")
        .lean();

      if (!existing) {
        return res.status(404).json({
          error: "Friendship not found",
        });
      }

      if (!existing.recipientId.equals(req.profileId)) {
        return res.status(403).json({
          error: "Only the recipient can accept or reject a request",
        });
      }

      return res.status(409).json({
        error: "Friend request is no longer pending",
      });
    }

    const [result] = await serializeFriendships([
      friendship,
    ]);

    return res.status(200).json({
      friendship: result,
    });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/friendships/:friendshipId
// Cancel a pending request, remove an accepted friendship,
// or clear a rejected relationship.
router.delete("/:friendshipId", async (req, res, next) => {
  try {
    const { friendshipId } = req.params;

    if (!isValidId(friendshipId)) {
      return res.status(400).json({
        error: "Invalid friendship ID",
      });
    }

    // Read the current state so the requested deletion
    // cannot silently change into a different action.
    const existing = await Friendship.findOne({
      _id: friendshipId,
      ...participantFilter(req.profileId),
    })
      .select("requesterId recipientId status")
      .lean();

    if (!existing) {
      return res.status(404).json({
        error: "Friendship not found",
      });
    }

    const filter = {
      _id: friendshipId,
      status: existing.status,
    };

    if (existing.status === "rejected") {
      return res.status(409).json({
        error: "Send a new friend request to retry a rejected relationship",
     });
    }

    if (existing.status === "pending") {
      if (!existing.requesterId.equals(req.profileId)) {
        return res.status(403).json({
          error: "Only the requester can cancel a pending request",
        });
      }

      filter.requesterId = req.profileId;
    } else {
      Object.assign(
        filter,
        participantFilter(req.profileId)
      );
    }

    // The delete succeeds only if the state and authorized
    // participant still match at the time of deletion.
    const deleted = await Friendship.findOneAndDelete(
      filter
    );

    if (!deleted) {
      return res.status(409).json({
        error: "Friendship changed before deletion. Refresh and retry.",
      });
    }

    return res.status(204).end();
  } catch (error) {
    next(error);
  }
});

export default router;
