import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const testEnv = parseEnv(
  readFileSync(
    new URL("../test.env.example", import.meta.url),
    "utf8"
  )
);

// Refuse to run against another database or a remote server.
if (
  testEnv.NODE_ENV !== "test" ||
  testEnv.MONGODB_URI !==
    "mongodb://mongo:27017/echosystem_test"
) {
  throw new Error("Tests require the local echosystem_test database");
}

// Override inherited development settings for this test process only.
Object.assign(process.env, testEnv);

delete process.env.GOOGLE_CLIENT_ID;
delete process.env.GOOGLE_CLIENT_SECRET;