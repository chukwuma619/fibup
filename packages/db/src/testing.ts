import { PGlite } from "@electric-sql/pglite"
import { drizzle } from "drizzle-orm/pglite"
import { migrate } from "drizzle-orm/pglite/migrator"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { setDb, type Database } from "./client.ts"
import * as schema from "./schema/index.ts"

export type TestDatabase = {
  client: PGlite
  reset: () => Promise<void>
  close: () => Promise<void>
}

export async function openTestDatabase(): Promise<TestDatabase> {
  const client = new PGlite()
  const database = drizzle(client, { schema })
  await migrate(database, {
    migrationsFolder: resolve(
      dirname(fileURLToPath(import.meta.url)),
      "../drizzle"
    ),
  })
  setDb(database as unknown as Database)
  return {
    client,
    reset: async () => {
      await client.exec(
        'TRUNCATE order_secrets, pay_requests, saved_recipients, orders, price_ticks, node_liquidity, passkey, verification, account, session, "user" CASCADE'
      )
    },
    close: async () => {
      await client.close()
    },
  }
}
