const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

const app = express();
const port = Number(process.env.PORT || 5000);

app.use(cors({
    origin: process.env.WEB_ORIGIN || "http://localhost:3000",
}));
app.use(express.json());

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

    await mongoose.connect(process.env.MONGODB_URI);

    app.listen(port, "0.0.0.0", () => {
        console.log(`API listening on port ${port}`);
    });
}

start().catch((error) => {
    console.error("API startup failed:", error.message);
    process.exit(1);
});