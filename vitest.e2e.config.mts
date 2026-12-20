import { defineConfig } from "vitest/config"

// Browser tests against a running app: see e2e/app.test.ts.
export default defineConfig({
  test: {
    environment: "node",
    include: ["e2e/**/*.test.ts"],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    // They share one database.
    fileParallelism: false,
  },
})
