import { parseAppSecret } from "@workspace/db/worker"
import {
  isFiberCurrency,
  isFiberHashAlgorithm,
  type FiberCurrency,
  type FiberHashAlgorithm,
} from "@workspace/fiber"
import type { VtpassKeys } from "@workspace/providers"

const DEFAULT_FIBER_RPC_URL = "http://127.0.0.1:8227"

export type WorkerConfig = {
  databaseUrl: string
  appSecret: Uint8Array
  fiberRpcUrl: string
  coinGeckoApiKey: string
  currency: FiberCurrency
  hashAlgorithm: FiberHashAlgorithm
  pollMs: number
  vtpass?: {
    keys: VtpassKeys
    baseUrl?: string
  }
}

export function readWorkerConfig(
  env: Record<string, string | undefined>
): WorkerConfig {
  const demo = env.DEMO_MODE === "true"
  return {
    databaseUrl: required(env.DATABASE_URL, "DATABASE_URL"),
    appSecret: parseAppSecret(required(env.APP_SECRET, "APP_SECRET")),
    fiberRpcUrl: readRpc(env.FIBER_RPC_URL),
    coinGeckoApiKey: required(env.COINGECKO_API_KEY, "COINGECKO_API_KEY"),
    currency: readCurrency(env.FIBER_CURRENCY),
    hashAlgorithm: readHashAlgorithm(env.FIBER_HASH_ALGORITHM),
    pollMs: readPoll(env.WORKER_POLL_MS),
    vtpass: readVtpass(env, demo),
  }
}

function readRpc(value: string | undefined): string {
  const trimmed = value?.trim() ?? ""
  if (trimmed === "") return DEFAULT_FIBER_RPC_URL
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    throw new Error("FIBER_RPC_URL must be an http(s) URL")
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("FIBER_RPC_URL must be an http(s) URL")
  }
  return trimmed
}

function readCurrency(value: string | undefined): FiberCurrency {
  const currency = value?.trim() || "Fibt"
  if (!isFiberCurrency(currency)) {
    throw new Error(`FIBER_CURRENCY is not a Fiber currency: ${currency}`)
  }
  return currency
}

function readHashAlgorithm(value: string | undefined): FiberHashAlgorithm {
  const algorithm = value?.trim() || "ckb_hash"
  if (!isFiberHashAlgorithm(algorithm)) {
    throw new Error(`FIBER_HASH_ALGORITHM is not supported: ${algorithm}`)
  }
  return algorithm
}

function readPoll(value: string | undefined): number {
  if (value === undefined || value.trim() === "") return 2_000
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 200) {
    throw new Error("WORKER_POLL_MS must be an integer of at least 200")
  }
  return parsed
}

function readVtpass(
  env: Record<string, string | undefined>,
  demo: boolean
): WorkerConfig["vtpass"] {
  const apiKey = env.VTPASS_API_KEY?.trim() ?? ""
  const publicKey = env.VTPASS_PUBLIC_KEY?.trim() ?? ""
  const secretKey = env.VTPASS_SECRET_KEY?.trim() ?? ""
  const present = [apiKey, publicKey, secretKey].filter((key) => key !== "")
  if (present.length === 0) {
    if (demo) return undefined
    throw new Error(
      "VTPASS_API_KEY, VTPASS_PUBLIC_KEY, and VTPASS_SECRET_KEY are required"
    )
  }
  if (present.length !== 3) {
    throw new Error(
      "VTPASS_API_KEY, VTPASS_PUBLIC_KEY, and VTPASS_SECRET_KEY must all be set"
    )
  }
  const baseUrl = env.VTPASS_BASE_URL?.trim()
  return {
    keys: { apiKey, publicKey, secretKey },
    baseUrl: baseUrl === "" ? undefined : baseUrl,
  }
}

function required(value: string | undefined, name: string): string {
  const trimmed = value?.trim() ?? ""
  if (trimmed === "") {
    throw new Error(`${name} is required`)
  }
  return trimmed
}
