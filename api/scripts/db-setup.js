import mongoose from "mongoose";
import Profile from "../models/profile.js";
import Friendship from "../models/friendship.js";

const models = [Profile, Friendship];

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

      if (existing.length === 0) {
        await model.createCollection();
      }

      await model.createIndexes();

      console.log(`Collection and indexes ready: ${collectionName}`);
    }
  } finally {
    await mongoose.disconnect();
  }
}

setupDatabase().catch((error) => {
  console.error(`Database setup failed (${error.name}).`);
  process.exitCode = 1;
});