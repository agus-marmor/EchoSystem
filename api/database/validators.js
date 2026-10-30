export const validators = {
    profiles: {
        $jsonSchema: {
            bsonType: "object",
            required: [
                "userId",
                "username",
                "displayName",
                "createdAt",
                "updatedAt",
            ],
            properties: {
                _id: {
                    bsonType: "objectId",
                },
                userId: {
                    bsonType: "objectId",
                    description: "References the authentication user's _id",
                },
                username: {
                    bsonType: "string",
                    minLength: 3,
                    maxLength: 30,
                    pattern: "^[a-z0-9_]+$",
                    description: "Lowercase letters, numbers, and underscores only",
                },
                displayName: {
                    bsonType: "string",
                    minLength: 1,
                    maxLength: 80,
                },
                bio: {
                    bsonType: "string",
                    maxLength: 500,
                },
                avatarUrl: {
                    bsonType: "string",
                    description: "URL to the user's avatar image",
                },
                favoriteGenres: {
                    bsonType: "array",
                    maxItems: 10,
                    uniqueItems: true,
                    items: {
                        bsonType: "string",
                        minLength: 1,
                        maxLength: 50,
                    },
                },
                createdAt: {
                    bsonType: "date",
                },
                updatedAt: {
                    bsonType: "date",
                },
            }
        }
    },
    friendships: {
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
    },
    songs: {
        $jsonSchema: {
            bsonType: "object",
            required: [
                "provider",
                "providerTrackId",
                "title",
                "artist",
                "release",
                "durationSeconds",
                "explicit",
                "externalUrl",
                "metadataFetchedAt",
                "createdAt",
                "updatedAt",
            ],
            properties: {
                _id: {
                    bsonType: "objectId",
                },
                provider: {
                    bsonType: "string",
                    enum: ["deezer"],
                },
                providerTrackId: {
                    bsonType: "string",
                    pattern: "^[0-9]+$",
                },
                isrc: {
                    bsonType: "string",
                    pattern: "^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$",
                },
                title: {
                    bsonType: "string",
                    minLength: 1,
                    maxLength: 500,
                    pattern: "\\S",
                },
                version: {
                    bsonType: "string",
                    maxLength: 500,
                },
                artist: {
                    bsonType: "object",
                    required: ["providerArtistId", "name"],
                    properties: {
                        providerArtistId: {
                            bsonType: "string",
                            pattern: "^[0-9]+$",
                        },
                        name: {
                            bsonType: "string",
                            minLength: 1,
                            maxLength: 500,
                            pattern: "\\S",
                        },
                    },
                },
                release: {
                    bsonType: "object",
                    required: ["providerReleaseId", "title"],
                    properties: {
                        providerReleaseId: {
                            bsonType: "string",
                            pattern: "^[0-9]+$",
                        },
                        title: {
                            bsonType: "string",
                            minLength: 1,
                            maxLength: 500,
                            pattern: "\\S",
                        },
                        coverUrl: {
                            bsonType: "string",
                            maxLength: 2048,
                            pattern: "^https?://",
                        },
                    },
                },
                durationSeconds: {
                    bsonType: ["int", "long", "double"],
                    minimum: 0,
                    maximum: 9007199254740991,
                    multipleOf: 1,
                },
                explicit: {
                    bsonType: "bool",
                },
                externalUrl: {
                    bsonType: "string",
                    maxLength: 2048,
                    pattern: "^https?://",
                },
                metadataFetchedAt: {
                    bsonType: "date",
                },
                createdAt: {
                    bsonType: "date",
                },
                updatedAt: {
                    bsonType: "date",
                },
            },
        },
    },
};