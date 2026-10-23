import mongoose from "mongoose";
import app from "./app.js";
import { authMongoClient } from "./auth.js";

const port = Number(process.env.PORT || 5000);

async function start() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is required");
  }

  await authMongoClient.connect();
  await mongoose.connect(process.env.MONGODB_URI);

  app.listen(port, "0.0.0.0", () => {
    console.log(`API listening on port ${port}`);
  });
}

start().catch((error) => {
  console.error("API startup failed:", error.message);
  process.exit(1);
});