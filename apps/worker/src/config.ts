import { parseAppSecret } from "@workspace/db/worker"
import {
  isFiberCurrency,
  isFiberHashAlgorithm,
  type FiberCurrency,
  type FiberHashAlgorithm,
} from "@workspace/fiber"

import {
  DEFAULT_HOLD_DEADLINE_MS,
  MAX_SAFE_HOLD_MS,
  MIN_HOLD_DEADLINE_MS,
} from "./lib/hold-window.ts"
import {
  DEFAULT_WORKER_CONCURRENCY,
  MAX_WORKER_CONCURRENCY,
  MIN_WORKER_CONCURRENCY,
} from "./types.ts"

const DEFAULT_FIBER_RPC_URL = "http://127.0.0.1:8227"
const DEFAULT_DEMO_BUYER_MAX_SHANNONS = 5_000_000_000n

export type WorkerConfig = {
  databaseUrl: string
  appSecret: Uint8Array
  fiberRpcUrl: string
  demoBuyerFiberRpcUrl?: string
  demoBuyerMaxShannons: bigint
  coinGeckoApiKey?: string
  currency: FiberCurrency
  hashAlgorithm: FiberHashAlgorithm
  pollMs: number
  holdDeadlineMs: number
  concurrency: number
}

export function readWorkerConfig(
  env: Record<string, string | undefined>
): WorkerConfig {
  return {
    databaseUrl: required(
      env.WORKER_DATABASE_URL?.trim() || env.DATABASE_URL,
      "WORKER_DATABASE_URL"
    ),
    appSecret: parseAppSecret(required(env.APP_SECRET, "APP_SECRET")),
    fiberRpcUrl: readRpc(env.FIBER_RPC_URL),
    demoBuyerFiberRpcUrl: readOptionalRpc(
      env.DEMO_BUYER_FIBER_RPC_URL,
      "DEMO_BUYER_FIBER_RPC_URL"
    ),
    demoBuyerMaxShannons: readPositiveBigint(
      env.DEMO_BUYER_MAX_SHANNONS,
      DEFAULT_DEMO_BUYER_MAX_SHANNONS,
      "DEMO_BUYER_MAX_SHANNONS"
    ),
    coinGeckoApiKey: env.COINGECKO_API_KEY?.trim() || undefined,
    currency: readCurrency(env.FIBER_CURRENCY),
    hashAlgorithm: readHashAlgorithm(env.FIBER_HASH_ALGORITHM),
    pollMs: readPoll(env.WORKER_POLL_MS),
    holdDeadlineMs: readHoldDeadline(env.HOLD_DEADLINE_MS),
    concurrency: readConcurrency(env.WORKER_CONCURRENCY),
  }
}

function readRpc(value: string | undefined): string {
  const trimmed = value?.trim() ?? ""
  if (trimmed === "") return DEFAULT_FIBER_RPC_URL
  return validateHttpUrl(trimmed, "FIBER_RPC_URL")
}

function readOptionalRpc(
  value: string | undefined,
  name: string
): string | undefined {
  const trimmed = value?.trim() ?? ""
  if (trimmed === "") return undefined
  return validateHttpUrl(trimmed, name)
}

function validateHttpUrl(trimmed: string, name: string): string {
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    throw new Error(`${name} must be an http(s) URL`)
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`${name} must be an http(s) URL`)
  }
  return trimmed
}

function readPositiveBigint(
  value: string | undefined,
  fallback: bigint,
  name: string
): bigint {
  const trimmed = value?.trim() ?? ""
  if (trimmed === "") return fallback
  try {
    const parsed = BigInt(trimmed)
    if (parsed <= 0n) throw new Error("not positive")
    return parsed
  } catch {
    throw new Error(`${name} must be a positive integer`)
  }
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
  if (!Number.isSafeInteger(parsed) || parsed < 200 || parsed > 3_600_000) {
    throw new Error("WORKER_POLL_MS must be an integer between 200 and 3600000")
  }
  return parsed
}

function readHoldDeadline(value: string | undefined): number {
  if (value === undefined || value.trim() === "") {
    return DEFAULT_HOLD_DEADLINE_MS
  }
  const parsed = Number(value)
  if (
    !Number.isSafeInteger(parsed) ||
    parsed < MIN_HOLD_DEADLINE_MS ||
    parsed > MAX_SAFE_HOLD_MS
  ) {
    throw new Error(
      `HOLD_DEADLINE_MS must be an integer between ${MIN_HOLD_DEADLINE_MS} and ${MAX_SAFE_HOLD_MS}`
    )
  }
  return parsed
}

function readConcurrency(value: string | undefined): number {
  if (value === undefined || value.trim() === "") {
    return DEFAULT_WORKER_CONCURRENCY
  }
  const parsed = Number(value)
  if (
    !Number.isSafeInteger(parsed) ||
    parsed < MIN_WORKER_CONCURRENCY ||
    parsed > MAX_WORKER_CONCURRENCY
  ) {
    throw new Error(
      `WORKER_CONCURRENCY must be an integer between ${MIN_WORKER_CONCURRENCY} and ${MAX_WORKER_CONCURRENCY}`
    )
  }
  return parsed
}

function required(value: string | undefined, name: string): string {
  const trimmed = value?.trim() ?? ""
  if (trimmed === "") {
    throw new Error(`${name} is required`)
  }
  return trimmed
}
