const appDb = db.getSiblingDB("echosystem");
const now = new Date();


// Fixed IDs make this script repeatable.
// These demo profiles use placeholder user IDs and do not create sign-in accounts.
const profiles = [
    {
        _id: ObjectId("000000000000000000000101"),
        userId: ObjectId("000000000000000000000201"),
        username: "alex_sounds",
        displayName: "Alex Rivera",
        bio: "Collecting records and discovering indie albums.",
        favoriteGenres: ["indie", "alternative"],
    },
    {
        _id: ObjectId("000000000000000000000102"),
        userId: ObjectId("000000000000000000000202"),
        username: "jazz_jamie",
        displayName: "Jamie Chen",
        bio: "Always looking for the next great jazz record.",
        favoriteGenres: ["jazz", "soul"],
    },
    {
        _id: ObjectId("000000000000000000000103"),
        userId: ObjectId("000000000000000000000203"),
        username: "beats_sam",
        displayName: "Sam Taylor",
        bio: "Hip-hop, electronic music, and late-night playlists.",
        favoriteGenres: ["hip-hop", "electronic", "lo-fi"],
    },
    {
        _id: ObjectId("000000000000000000000104"),
        userId: ObjectId("000000000000000000000204"),
        username: "pedro_en_vinilo",
        displayName: "Pedro Martinez",
        bio: "Exploring Latin American artists, classic rock, and new releases.",
        favoriteGenres: ["latin rock", "rock", "cumbia"],
    },
];

for (const profile of profiles) {
    const { _id, ...fields } = profile;

    appDb.profiles.updateOne(
        { _id },
        {
            $set: { ...fields, updatedAt: now },
            $setOnInsert: { createdAt: now },
        },
        { upsert: true }
    );
}

const friendships = [
    {
        _id: ObjectId("000000000000000000000301"),
        requesterId: profiles[0]._id,
        recipientId: profiles[1]._id,
        status: "accepted",
    },
    {
        _id: ObjectId("000000000000000000000302"),
        requesterId: profiles[2]._id,
        recipientId: profiles[0]._id,
        status: "accepted",
    },
    {
        _id: ObjectId("000000000000000000000303"),
        requesterId: profiles[3]._id,
        recipientId: profiles[0]._id,
        status: "pending",
    },
];

for (const friendship of friendships) {
    const { _id, requesterId, recipientId, status } = friendship;

    const [pairLow, pairHigh] = [requesterId, recipientId].sort(
        (a, b) => a.toHexString().localeCompare(b.toHexString())
    );

    appDb.friendships.updateOne(
        { _id },
        {
            $set: {
                requesterId,
                recipientId,
                pairLow,
                pairHigh,
                status,
                updatedAt: now,
            },
            $setOnInsert: { createdAt: now },
        },
        { upsert: true }
    );
}

print("Seeded 4 demo profiles and 3 demo friendships.");