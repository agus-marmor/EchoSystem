import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
    setupFiles: ["./tests/setup.js"],
    // Integration suites share one test database and some reset their collections.
    fileParallelism: false,
    hookTimeout: 30000,
  },
});