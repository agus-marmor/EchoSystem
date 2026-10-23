import { Router } from "express";
import { requireSession } from "../middleware/require-session.js";

const router = Router();

router.get("/", requireSession, (req, res) => {
  const { user } = req.authSession;

  res.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
    },
  });
});

export default router;