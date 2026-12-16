import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js"
import postgres, { type Sql } from "postgres"

import * as schema from "./schema/index.ts"

export type Database = PostgresJsDatabase<typeof schema>

let singleton: Database | undefined
let clientSingleton: Sql | undefined
const clientsByDb = new WeakMap<Database, Sql>()

export function createDb(databaseUrl: string): Database {
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set")
  }
  const client = postgres(databaseUrl, { max: 10, onnotice: () => {} })
  const database = drizzle({ client, schema })
  // Drizzle replaces postgres.js timestamptz serializers with an identity
  // function. postgres.js 4 then rejects raw Date parameters. Stringify them
  // after Drizzle installs that override.
  stringifyDateParameters(client)
  clientsByDb.set(database, client)
  clientSingleton = client
  return database
}

const DATE_OIDS = ["1184", "1082", "1083", "1114", "1182", "1185", "1115"]

function stringifyDateParameters(client: Sql): void {
  const serializers = client.options.serializers as Record<
    string,
    ((value: unknown) => unknown) | undefined
  >
  for (const oid of DATE_OIDS) {
    const current = serializers[oid]
    serializers[oid] = (value: unknown) => {
      if (value instanceof Date) return value.toISOString()
      return current === undefined ? value : current(value)
    }
  }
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
  clientSingleton = clientsByDb.get(database)
}

export async function closeDb(): Promise<void> {
  const client = clientSingleton
  clientSingleton = undefined
  singleton = undefined
  if (client !== undefined) {
    await client.end({ timeout: 5 })
  }
}
