import { existsSync, readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { drizzle } from "drizzle-orm/postgres-js"
import { migrate } from "drizzle-orm/postgres-js/migrator"
import postgres from "postgres"

import { ensureDbRoles } from "./ensure-db-roles.ts"

const rootEnvPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../.env"
)

const migrationsFolder = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../drizzle"
)

function loadRepoEnv(): void {
  if (!existsSync(rootEnvPath)) return
  for (const line of readFileSync(rootEnvPath, "utf8").split("\n")) {
    const trimmed = line.trim()
    if (trimmed.length === 0 || trimmed.startsWith("#")) continue
    const eq = trimmed.indexOf("=")
    if (eq <= 0) continue
    const key = trimmed.slice(0, eq).trim()
    if ((process.env[key] ?? "").trim() !== "") continue
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    process.env[key] = value
  }
}

function resolveOwnerUrl(): string {
  const migrateUrl = process.env.MIGRATE_DATABASE_URL?.trim() ?? ""
  if (migrateUrl !== "") return migrateUrl
  const databaseUrl = process.env.DATABASE_URL?.trim() ?? ""
  if (databaseUrl === "") {
    throw new Error("MIGRATE_DATABASE_URL or DATABASE_URL is required")
  }
  return databaseUrl
}

export async function runMigrations(): Promise<void> {
  loadRepoEnv()
  const ownerUrl = resolveOwnerUrl()
  const client = postgres(ownerUrl, { max: 1, onnotice: () => {} })
  try {
    await migrate(drizzle({ client }), { migrationsFolder })
  } finally {
    await client.end({ timeout: 5 })
  }
  await ensureDbRoles()
}

if (import.meta.main) {
  await runMigrations()
  console.log("Database migrations and role grants applied.")
}
