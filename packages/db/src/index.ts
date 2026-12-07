import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

export function createDb(databaseUrl: string) {
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set");
  }
  const sql = neon(databaseUrl);
  return drizzle({ client: sql });
}

export type Database = ReturnType<typeof createDb>;

export const db = createDb(process.env.DATABASE_URL ?? "");
