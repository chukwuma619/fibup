import { passkey } from "@better-auth/passkey"
import { APIError } from "better-auth/api"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { betterAuth } from "better-auth"
import { nextCookies } from "better-auth/next-js"
import { anonymous } from "better-auth/plugins"

import { authSchema, getDb, migrateAnonymousUserData } from "@workspace/db/web"

const COMPRESSED_PUBKEY_PATTERN = /^(02|03)[0-9a-f]{64}$/

const FIBER_PUBKEY_ERROR =
  "Fiber pubkey must be a 66-character compressed secp256k1 hex key starting with 02 or 03"

function authBaseURL(): string {
  return (process.env.BETTER_AUTH_URL?.trim() || "http://localhost:3000").replace(
    /\/+$/,
    ""
  )
}

function normalizeFiberPubkey(value: unknown): string | null {
  if (value == null) return null
  if (typeof value !== "string") {
    throw new APIError("BAD_REQUEST", { message: FIBER_PUBKEY_ERROR })
  }
  const cleaned = value.trim().toLowerCase()
  if (cleaned.length === 0) return null
  if (!COMPRESSED_PUBKEY_PATTERN.test(cleaned)) {
    throw new APIError("BAD_REQUEST", { message: FIBER_PUBKEY_ERROR })
  }
  return cleaned
}

function withFiberPubkey<T extends Record<string, unknown>>(data: T): T {
  if (!Object.hasOwn(data, "fiberPubkey")) return data
  return { ...data, fiberPubkey: normalizeFiberPubkey(data.fiberPubkey) }
}

const baseURL = authBaseURL()
const origin = new URL(baseURL)

export const auth = betterAuth({
  database: drizzleAdapter(getDb(), {
    provider: "pg",
    schema: authSchema,
  }),
  baseURL,
  emailAndPassword: {
    enabled: true,
  },
  user: {
    additionalFields: {
      fiberPubkey: {
        type: "string",
        required: false,
        defaultValue: null,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => ({ data: withFiberPubkey(user) }),
      },
      update: {
        before: async (user) => ({ data: withFiberPubkey(user) }),
      },
    },
  },
  plugins: [
    anonymous({
      onLinkAccount: async ({ anonymousUser, newUser }) => {
        await migrateAnonymousUserData(anonymousUser.user.id, newUser.user.id)
      },
    }),
    passkey({
      rpID: origin.hostname,
      rpName: "Fibup",
      origin: origin.origin,
    }),
    nextCookies(),
  ],
})

export type Session = typeof auth.$Infer.Session
