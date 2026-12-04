import musicDiscoveryRouter from "./routes/music-discovery.js";
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./auth.js";
import meRouter from "./routes/me.js";
import profileRouter from "./routes/profile.js";
import musicRouter from "./routes/music.js";
import reviewsRouter from "./routes/reviews.js";
import accountDeletionRouter from "./routes/account-deletion.js";
import feedRouter from "./routes/feed.js";
import friendshipRouter from "./routes/friendships.js";
import publicProfilesRouter from "./routes/public-profiles.js";
import trackRouter from "./routes/tracks.js";

const app = express();

app.use(
  cors({
    origin: process.env.WEB_ORIGIN || "http://localhost:3000",
    credentials: true,
  })
);

// Better Auth reads the request body itself, so mount it before express.json()
app.all("/api/auth/*splat", toNodeHandler(auth));

app.use(express.json());
app.use("/api/me", meRouter);
app.use("/api/me/account-deletion", accountDeletionRouter);
app.use("/api/profile", profileRouter);
app.use("/api/public-profiles", publicProfilesRouter);
app.use("/api/music", musicDiscoveryRouter);
app.use("/api/music", musicRouter);
app.use("/api/tracks", trackRouter);
app.use("/api/reviews", reviewsRouter);
app.use("/api/feed", feedRouter);
app.use("/api/friendships", friendshipRouter);
app.get("/health", (req, res) => {
  const connected = mongoose.connection.readyState === 1;

  res.status(connected ? 200 : 503).json({
    status: connected ? "ok" : "unavailable",
    database: connected ? "connected" : "disconnected",
  });
});

export default app;
