import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import { toNodeHandler} from "better-auth/node";
import { auth, authMongoClient } from "./auth.js";
import meRouter from "./routes/me.js";
import profileRouter from "./routes/profile.js";

const app = express();
const port = Number(process.env.PORT || 5000);

app.use(cors({
    origin: process.env.WEB_ORIGIN || "http://localhost:3000",
    credentials: true,
}));

app.all("/api/auth/*splat", toNodeHandler(auth)); // Handle all /api/auth/* requests with better-auth
app.use(express.json());
app.use("/api/me", meRouter);
app.use("/api/profile", profileRouter);

app.get("/health", (req, res) => {
    const connected = mongoose.connection.readyState === 1;

    res.status(connected ? 200 : 503).json({
        status: connected ? "ok" : "unavailable",
        database: connected ? "connected" : "disconnected",
    });
});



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