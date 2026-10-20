const appDb = db.getSiblingDB("echosystem");
const collectionName = "friendships";

const validator = {
    $and: [
        {
            $jsonSchema: {
                bsonType: "object",
                required: [
                    "requesterId",
                    "recipientId",
                    "status",
                    "createdAt",
                    "updatedAt",
                    "pairLow",
                    "pairHigh",
                ],
                properties: {
                    _id: {
                        bsonType: "objectId",
                    },
                    requesterId: {
                        bsonType: "objectId",
                        description: "Profile that sent the friend request",
                    },
                    recipientId: {
                        bsonType: "objectId",
                        description: "Profile that received the friend request",
                    },
                    status: {
                        enum: ["pending", "accepted", "rejected"],
                        description: "Status of the friendship",
                    },
                    createdAt: {
                        bsonType: "date",
                    },
                    updatedAt: {
                        bsonType: "date",
                    },
                    pairLow: { // This field is used to enforce a unique constraint on the friendship pair
                        bsonType: "objectId",
                        description: "Smaller of the two profile IDs",
                    },
                    pairHigh: { // This field is used to enforce a unique constraint on the friendship pair
                        bsonType: "objectId",
                        description: "Larger of the two profile IDs",
                    },
                },
            },
        },
        {
            // Ensure that pairLow is always less than pairHigh and that the requester and recipient IDs match the pairLow and pairHigh values
            $expr: {
                $and: [
                    { $lt: ["$pairLow", "$pairHigh"] }, // Ensure pairLow is less than pairHigh
                    {
                        $or: [
                            {
                                $and: [
                                    { $eq: ["$requesterId", "$pairLow"] }, // Ensure requesterId matches pairLow
                                    { $eq: ["$recipientId", "$pairHigh"] }, // Ensure recipientId matches pairHigh
                                ],
                            },
                            {
                                $and: [
                                    { $eq: ["$requesterId", "$pairHigh"] }, // Ensure requesterId matches pairHigh
                                    { $eq: ["$recipientId", "$pairLow"] }, // Ensure recipientId matches pairLow
                                ],
                            },
                        ],
                    },
                ],
            },
        },
    ],
};

const options = {
    validator,
    validationLevel: "strict",
    validationAction: "error",
};

if (appDb.getCollectionInfos({ name: collectionName }).length === 0) {
    appDb.createCollection(collectionName, options);
} else {
    assert.commandWorked(
        appDb.runCommand({
            collMod: collectionName,
            ...options,
        })
    );
}

// Create a unique index to ensure that the same pair of users cannot have multiple friendship records
appDb.friendships.createIndex(
    {
        pairLow: 1,
        pairHigh: 1,
    },
    {
        unique: true,
        name: "unique_friendship_pair",
    }
);

// Create indexes to optimize queries for outgoing and incoming friendships
appDb.friendships.createIndex(
    { requesterId: 1, status: 1 },
    { name: "outgoing_friendships" }
);
appDb.friendships.createIndex(
    { recipientId: 1, status: 1 },
    { name: "incoming_friendships" }
);

print("Friendships collection created or updated with validation rules and indexes.");
