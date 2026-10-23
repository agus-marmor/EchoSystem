import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../auth.js";

export async function requireSession(req, res, next) {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    req.authSession = session;
    next();
  } catch (error) {
    next(error);
  }
}