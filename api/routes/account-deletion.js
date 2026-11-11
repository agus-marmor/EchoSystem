import { createHash, randomBytes } from "node:crypto";
import { Router } from "express";
import mongoose from "mongoose";
import { auth } from "../auth.js";
import { sendEmail } from "../email.js";
import { requireSession } from "../middleware/require-session.js";
import { deleteAccountData } from "../services/delete-account-data.js";

const router = Router();
const confirmationLifetime = 15 * 60 * 1000;
const resendInterval = 60 * 1000;
const webOrigin = process.env.WEB_ORIGIN || "http://localhost:3000";
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const tokenHash = (token) => createHash("sha256").update(token).digest("hex");

router.use((req, res, next) => {
  if (process.env.ENABLE_ACCOUNT_DELETION !== "true") {
    return res.status(404).json({ error: "Not found" });
  }
  if (req.get("Origin") && req.get("Origin") !== webOrigin) {
    return res.status(403).json({ error: "Origin not allowed" });
  }
  next();
});

router.use(requireSession, (req, res, next) => {
  const { user, session } = req.authSession;
  const age = Date.now() - new Date(session.createdAt).getTime();
  if (!Number.isFinite(age) || age < 0 || age >= confirmationLifetime) {
    return res.status(403).json({ error: "Sign in again before deleting your account" });
  }
  if (!user.emailVerified) {
    return res.status(403).json({ error: "Verify your email before deleting your account" });
  }
  next();
});

router.post("/request", async (req, res, next) => {
  const user = req.authSession.user;
  const token = randomBytes(32).toString("base64url");
  const hash = tokenHash(token);
  const now = Date.now();
  const users = mongoose.connection.db.collection("user");
  const filter = { _id: new mongoose.Types.ObjectId(user.id), email: user.email, emailVerified: true };

  try {
    const result = await users.updateOne({
      ...filter,
      $or: [
        { "deletionConfirmation.requestedAt": { $exists: false } },
        { "deletionConfirmation.requestedAt": { $lte: new Date(now - resendInterval) } },
      ],
    }, {
      $set: {
        deletionConfirmation: {
          email: user.email,
          tokenHash: hash,
          requestedAt: new Date(now),
          expiresAt: new Date(now + confirmationLifetime),
        },
      },
    });
    if (!result.matchedCount) {
      if (!await users.findOne(filter, { projection: { _id: 1 } })) {
        return res.status(403).json({ error: "Sign in again before deleting your account" });
      }
      res.set("Retry-After", "60");
      return res.status(429).json({ error: "Wait before requesting another confirmation email" });
    }

    // Keep the token in the fragment so opening the page does not send it to the web server.
    const link = new URL("/confirm-account-deletion", webOrigin);
    link.hash = new URLSearchParams({ token }).toString();
    try {
      await sendEmail({
        to: user.email,
        subject: "Confirm account deletion",
        text: `Confirm deletion of your EchoSystem account: ${link.href}`,
      });
    } catch {
      await users.updateOne(
        { ...filter, "deletionConfirmation.tokenHash": hash },
        { $unset: { deletionConfirmation: "" } }
      );
      return res.status(503).json({ error: "Could not send the confirmation email" });
    }
    return res.status(202).json({ message: "Confirmation email sent" });
  } catch (error) {
    next(error);
  }
});

router.post("/confirm", async (req, res, next) => {
  const { token, confirm } = req.body ?? {};
  if (confirm !== true || typeof token !== "string" || !tokenPattern.test(token)) {
    return res.status(400).json({ error: "A valid token and explicit confirmation are required" });
  }

  try {
    const { authCookies } = await auth.$context;
    const deleted = await deleteAccountData(req.authSession.user.id, {
      confirmationHash: tokenHash(token),
    });
    if (!deleted) {
      return res.status(400).json({ error: "Invalid or expired confirmation token" });
    }

    const { name, attributes } = authCookies.sessionToken;
    res.clearCookie(name, {
      path: attributes.path,
      domain: attributes.domain,
      secure: attributes.secure,
      httpOnly: attributes.httpOnly,
      sameSite: attributes.sameSite,
    });
    return res.status(204).end();
  } catch (error) {
    next(error);
  }
});

export default router;
