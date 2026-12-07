import { neon } from "@neondatabase/serverless"
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http"

import * as schema from "./schema/index.ts"

export type Database = NeonHttpDatabase<typeof schema>

let singleton: Database | undefined

export function createDb(databaseUrl: string): Database {
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set")
  }
  return drizzle({ client: neon(databaseUrl), schema })
}

/** The process-wide connection. Tests replace it with `setDb`. */
export function getDb(): Database {
  if (singleton === undefined) {
    singleton = createDb(process.env.DATABASE_URL ?? "")
  }
  return singleton
}

export function setDb(database: Database): void {
  singleton = database
}
