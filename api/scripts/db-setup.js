import mongoose from "mongoose";
import Profile from "../models/profile.js";
import Friendship from "../models/friendship.js";
import Song from "../models/song.js";
import Review from "../models/review.js";
import ReviewLike from "../models/review-like.js";
import ReviewComment from "../models/review-comment.js";
import { setupAuthIndexes } from "../database/auth-indexes.js"
import { validators } from "../database/validators.js";

const models = [Profile, Friendship, Song, Review, ReviewLike, ReviewComment];

async function setupDatabase() {
    const uri = process.env.MONGODB_URI;

    if (!uri) {
        throw new Error("MONGODB_URI is required");
    }

    const databaseName = new URL(uri).pathname.slice(1);

    if (!["echosystem", "echosystem_test"].includes(databaseName)) {
        throw new Error(
            "MONGODB_URI must explicitly select echosystem or echosystem_test"
        );
    }

    try {
        await mongoose.connect(uri, {
            autoCreate: false,
            autoIndex: false,
        });

        console.log(`Setting up database: ${mongoose.connection.name}`);

        for (const model of models) {
            const collectionName = model.collection.collectionName;

            const existing = await mongoose.connection.db
                .listCollections({ name: collectionName }, { nameOnly: true })
                .toArray();

            const validator = validators[collectionName];

            if (!validator) {
                throw new Error(`Missing database validator for ${collectionName}`);
            }

            const options = {
                validator,
                validationLevel: "strict",
                validationAction: "error",
            };

            // Apply validator changes in place so setup can be rerun without dropping data.
            if (existing.length === 0) {
                await mongoose.connection.db.createCollection(collectionName, options);
            } else {
                await mongoose.connection.db.command({
                    collMod: collectionName,
                    ...options,
                });
            }

            await model.createIndexes();
            if (collectionName === "reviews") {
                const reviews = mongoose.connection.db.collection("reviews");
                // Remove retired lyric excerpts from existing reviews without changing their timestamps.
                await reviews.updateMany(
                    { annotations: { $exists: true } },
                    { $unset: { annotations: "" } }
                );
                const indexes = await reviews.indexes();

                if (indexes.some(({ name }) => name === "unique_profile_song_review")) {
                    await reviews.dropIndex("unique_profile_song_review");
                }
            }

            console.log(`Collection, validator, and indexes ready: ${collectionName}`);
        }
        await setupAuthIndexes(mongoose.connection.db);
    } finally {
        await mongoose.disconnect();
    }
}

setupDatabase().catch((error) => {
    console.error(`Database setup failed (${error.name}).`);
    process.exitCode = 1;
});