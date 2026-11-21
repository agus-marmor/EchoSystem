import { MongoClient } from "mongodb";
import { backfillSongGenres } from "../services/backfill-song-genres.js";

async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--dry-run" && !/^--limit=[1-9]\d*$/.test(arg))) {
    throw new Error("Usage: npm run db:backfill-genres -- [--dry-run] [--limit=100]");
  }
  const uri = process.env.MONGODB_URI;
  if (!uri || !["echosystem", "echosystem_test"].includes(new URL(uri).pathname.slice(1))) {
    throw new Error("MONGODB_URI must explicitly select echosystem or echosystem_test");
  }
  const client = new MongoClient(uri);
  try {
    await client.connect();
    const summary = await backfillSongGenres(client.db().collection("songs"), {
      dryRun: args.includes("--dry-run"),
      limit: Number(args.find((arg) => arg.startsWith("--limit="))?.slice(8) ?? 100),
    });
    console.log(JSON.stringify(summary));
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error("Genre backfill failed (" + error.name + ").");
  process.exitCode = 1;
});
