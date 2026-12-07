import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js"
import postgres, { type Sql } from "postgres"

import * as schema from "./schema/index.ts"

export type Database = PostgresJsDatabase<typeof schema>

let singleton: Database | undefined
let clientSingleton: Sql | undefined

export function createDb(databaseUrl: string): Database {
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set")
  }
  const client = postgres(databaseUrl, { max: 10, onnotice: () => {} })
  clientSingleton = client
  return drizzle({ client, schema })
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
  clientSingleton = undefined
}

export async function closeDb(): Promise<void> {
  const client = clientSingleton
  clientSingleton = undefined
  singleton = undefined
  if (client !== undefined) {
    await client.end({ timeout: 5 })
  }
}
