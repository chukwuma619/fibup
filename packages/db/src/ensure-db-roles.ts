import { randomBytes } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import postgres, { type Sql } from "postgres"

import {
  orderColumnName,
  publicOrderColumns,
  webOrderInsertColumns,
  webOrderUpdateColumns,
} from "./order-columns.ts"

const rootEnvPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../.env"
)

const WEB_ROLE = "fibup_web"
const WORKER_ROLE = "fibup_worker"

type EnvFile = {
  text: string
  values: Map<string, string>
}

export async function ensureDbRoles(): Promise<void> {
  const file = readEnvFile()
  applyMissing(file.values)
  const ownerUrl = ownerDatabaseUrl(file.values)
  const webPassword = requiredPassword(file.values, "WEB_DATABASE_PASSWORD")
  const workerPassword = requiredPassword(
    file.values,
    "WORKER_DATABASE_PASSWORD"
  )

  const owner = postgres(ownerUrl, { max: 1, onnotice: () => {} })
  try {
    await createLogin(owner, WEB_ROLE, webPassword)
    await createLogin(owner, WORKER_ROLE, workerPassword)
    await grantRoles(owner)
  } finally {
    await owner.end({ timeout: 2 })
  }

  const webUrl = roleUrl(ownerUrl, WEB_ROLE, webPassword)
  const workerUrl = roleUrl(ownerUrl, WORKER_ROLE, workerPassword)
  await assertRoleBoundary(webUrl, workerUrl)
  writeRoleEnv(file, ownerUrl, webUrl, workerUrl, webPassword, workerPassword)
}

async function createLogin(
  db: Sql,
  role: string,
  password: string
): Promise<void> {
  const existing = await db<{ rolname: string }[]>`
    SELECT rolname FROM pg_roles WHERE rolname = ${role}
  `
  if (existing.length === 0) {
    await db.unsafe(
      `CREATE ROLE ${role} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT`
    )
  }
  const quotedRows = await db<{ quoted: string }[]>`
    SELECT quote_literal(${password}::text) AS quoted
  `
  const quoted = quotedRows[0]?.quoted
  if (quoted === undefined || !quoted.startsWith("'")) {
    throw new Error(`could not quote password for ${role}`)
  }
  await db.unsafe(`ALTER ROLE ${role} WITH LOGIN PASSWORD ${quoted}`)
}

async function grantRoles(db: Sql): Promise<void> {
  const connectRows = await db<{ grantConnect: string }[]>`
    SELECT format(
      'GRANT CONNECT ON DATABASE %I TO fibup_web, fibup_worker',
      current_database()
    ) AS "grantConnect"
  `
  const grantConnect = connectRows[0]?.grantConnect
  if (grantConnect === undefined) {
    throw new Error("could not grant database connect")
  }
  await db.unsafe(grantConnect)
  await db.unsafe("GRANT USAGE ON SCHEMA public TO fibup_web, fibup_worker")
  await db.unsafe(
    "GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO fibup_web, fibup_worker"
  )
  await db.unsafe(`
    REVOKE ALL ON TABLE
      "user", session, account, verification, passkey,
      saved_recipients, pay_requests
    FROM fibup_worker
  `)
  await db.unsafe(`
    ALTER DEFAULT PRIVILEGES IN SCHEMA public
    REVOKE ALL ON TABLES FROM fibup_worker
  `)
  await db.unsafe(`
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
      orders, order_secrets, price_ticks, node_liquidity
    TO fibup_worker
  `)
  await db.unsafe(`
    GRANT SELECT (id, latest_order_id, fulfilled_at),
          UPDATE (fulfilled_at, updated_at)
    ON TABLE pay_requests TO fibup_worker
  `)
  await db.unsafe(`
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
      "user", session, account, verification, passkey,
      pay_requests, saved_recipients
    TO fibup_web
  `)
  await db.unsafe(
    "GRANT SELECT ON TABLE price_ticks, node_liquidity TO fibup_web"
  )
  await db.unsafe("REVOKE ALL ON TABLE orders, order_secrets FROM fibup_web")
  const readable = Object.values(publicOrderColumns)
    .map((column) => orderColumnName(column))
    .join(", ")
  const insertable = webOrderInsertColumns
    .map((column) => orderColumnName(column))
    .join(", ")
  const updatable = webOrderUpdateColumns
    .map((column) => orderColumnName(column))
    .join(", ")
  await db.unsafe(`GRANT SELECT (${readable}) ON orders TO fibup_web`)
  await db.unsafe(`GRANT INSERT (${insertable}) ON orders TO fibup_web`)
  await db.unsafe(`GRANT UPDATE (${updatable}) ON orders TO fibup_web`)
}

async function assertRoleBoundary(
  webUrl: string,
  workerUrl: string
): Promise<void> {
  const web = postgres(webUrl, { max: 1, onnotice: () => {} })
  const worker = postgres(workerUrl, { max: 1, onnotice: () => {} })
  try {
    await web`SELECT id FROM orders LIMIT 0`
    await expectDenied(
      web`SELECT preimage_ciphertext FROM order_secrets LIMIT 0`
    )
    await expectDenied(
      web`UPDATE orders SET status = 'creating_invoice' WHERE false`
    )
    await web`UPDATE orders SET updated_at = updated_at WHERE false`
    await worker`SELECT preimage_ciphertext FROM order_secrets LIMIT 0`
    await expectDenied(worker`SELECT id FROM "user" LIMIT 0`)
  } finally {
    await web.end({ timeout: 2 })
    await worker.end({ timeout: 2 })
  }
}

async function expectDenied(query: Promise<unknown>): Promise<void> {
  try {
    await query
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "42501"
    ) {
      return
    }
    throw error
  }
  throw new Error("fibup_web was allowed to touch a Fiber secret column")
}

function readEnvFile(): EnvFile {
  if (!existsSync(rootEnvPath)) {
    return { text: "", values: new Map() }
  }
  const text = readFileSync(rootEnvPath, "utf8")
  return { text, values: parseEnv(text) }
}

function parseEnv(text: string): Map<string, string> {
  const values = new Map<string, string>()
  for (const line of text.split("\n")) {
    const trimmed = line.trim()
    if (trimmed.length === 0 || trimmed.startsWith("#")) continue
    const eq = trimmed.indexOf("=")
    if (eq <= 0) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    values.set(key, value)
  }
  return values
}

function applyMissing(values: Map<string, string>): void {
  for (const [key, value] of values) {
    if ((process.env[key] ?? "").trim() === "") {
      process.env[key] = value
    }
  }
  for (const key of [
    "DATABASE_URL",
    "MIGRATE_DATABASE_URL",
    "WORKER_DATABASE_URL",
    "WEB_DATABASE_PASSWORD",
    "WORKER_DATABASE_PASSWORD",
  ]) {
    const fromProcess = process.env[key]?.trim()
    if (fromProcess) values.set(key, fromProcess)
  }
}

function ownerDatabaseUrl(values: Map<string, string>): string {
  const migrate = values.get("MIGRATE_DATABASE_URL")?.trim() ?? ""
  if (migrate !== "") return migrate
  const current = values.get("DATABASE_URL")?.trim() ?? ""
  if (current === "") {
    throw new Error("DATABASE_URL or MIGRATE_DATABASE_URL is required")
  }
  const username = new URL(current).username
  if (username === WEB_ROLE || username === WORKER_ROLE) {
    throw new Error(
      "MIGRATE_DATABASE_URL must be the database owner, not fibup_web or fibup_worker"
    )
  }
  return current
}

function requiredPassword(values: Map<string, string>, key: string): string {
  const existing = values.get(key)?.trim() ?? ""
  if (existing !== "") return existing
  const generated = randomBytes(18).toString("hex")
  values.set(key, generated)
  return generated
}

function roleUrl(ownerUrl: string, role: string, password: string): string {
  const parsed = new URL(ownerUrl)
  parsed.username = role
  parsed.password = password
  return parsed.toString()
}

function writeRoleEnv(
  file: EnvFile,
  ownerUrl: string,
  webUrl: string,
  workerUrl: string,
  webPassword: string,
  workerPassword: string
): void {
  if (!existsSync(rootEnvPath)) return
  let text =
    file.text.endsWith("\n") || file.text.length === 0
      ? file.text
      : `${file.text}\n`
  text = upsert(text, "MIGRATE_DATABASE_URL", ownerUrl)
  text = upsert(text, "WEB_DATABASE_PASSWORD", webPassword)
  text = upsert(text, "WORKER_DATABASE_PASSWORD", workerPassword)
  text = upsert(text, "DATABASE_URL", webUrl)
  text = upsert(text, "WORKER_DATABASE_URL", workerUrl)
  if (text !== file.text) {
    writeFileSync(rootEnvPath, text)
  }
}

function upsert(text: string, key: string, value: string): string {
  const line = `${key}=${value}`
  const pattern = new RegExp(`^${key}=.*$`, "m")
  if (pattern.test(text)) return text.replace(pattern, () => line)
  return `${text}${line}\n`
}

if (import.meta.main) {
  await ensureDbRoles()
  console.log(
    "fibup_web can place orders and read public status. It cannot read the preimage or change Fiber state. fibup_worker can."
  )
}
