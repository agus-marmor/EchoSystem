import { Router } from "express";
import { deezerService, DeezerError } from "../services/deezer.js";

const router = Router();

function parseInteger(value, fallback, max) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed <= max ? parsed : null;
}

router.get("/search", async (req, res) => {
  const q = req.query.q;
  const page = parseInteger(req.query.page, 1, 1000);
  const limit = parseInteger(req.query.limit, 10, 25);

  if (typeof q !== "string" || !q.trim() || q.trim().length > 100 || page === null || limit === null) {
    return res.status(400).json({
      error: { code: "INVALID_SEARCH", message: "Provide q (1–100 characters), page (1–1000), and limit (1–25)." },
    });
  }

  try {
    const result = await deezerService.search(q.trim().replace(/\s+/g, " "), page, limit);
    return res.status(200).json(result);
  } catch (error) {
    if (!(error instanceof DeezerError)) {
      console.error("Unexpected music search error:", error);
    }
    const status = error instanceof DeezerError ? error.status : 500;
    if (error instanceof DeezerError && error.code === "DEEZER_RATE_LIMITED") {
      res.set("Retry-After", "5");
    }
    return res.status(status).json({
      error: {
        code: error instanceof DeezerError ? error.code : "INTERNAL_ERROR",
        message: error instanceof DeezerError ? error.message : "Unexpected search error",
      },
    });
  }
});

export default router;

