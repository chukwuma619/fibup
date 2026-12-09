import { existsSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { config } from "dotenv"
import { defineConfig } from "drizzle-kit"

const rootEnv = resolve(dirname(fileURLToPath(import.meta.url)), "../../.env")
if (existsSync(rootEnv)) {
  config({ path: rootEnv })
}

export default defineConfig({
  schema: "./src/schema/index.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url:
      process.env.MIGRATE_DATABASE_URL ??
      process.env.DATABASE_URL ??
      "postgres://localhost:5432/fibup",
  },
})
