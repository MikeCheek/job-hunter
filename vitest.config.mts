import { defineConfig } from "vitest/config"
import path from "path"

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Some modules import the Prisma client at load time; tests never touch
    // the database, but the client still needs a URL to construct.
    env: { DATABASE_URL: "postgresql://test:test@localhost:5432/test" },
  },
})
