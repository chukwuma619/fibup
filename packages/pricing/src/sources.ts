import { PriceError } from "./errors.ts"
import { verifyTick } from "./math.ts"
import type { VerifiedTick } from "./types.ts"

export const COINGECKO_PRICE_URL =
  "https://api.coingecko.com/api/v3/simple/price?ids=nervos-network&vs_currencies=usd,ngn,ghs,kes,gbp,eur"

export const BINANCE_CKBUSDT_URL =
  "https://data-api.binance.vision/api/v3/ticker/price?symbol=CKBUSDT"

const DEFAULT_PRICE_TIMEOUT_MS = 8_000

export type PriceFetch = (url: string, init?: RequestInit) => Promise<Response>

export async function fetchVerifiedTick(
  input: {
    apiKey?: string
    fetchImpl?: PriceFetch
    now?: Date
    timeoutMs?: number
  } = {}
): Promise<VerifiedTick> {
  const apiKey = input.apiKey?.trim() ?? ""
  const fetchImpl = input.fetchImpl ?? fetch
  const now = input.now ?? new Date()
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new PriceError("now must be a valid date", "invalid")
  }
  const timeoutMs = input.timeoutMs ?? DEFAULT_PRICE_TIMEOUT_MS
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    throw new PriceError("timeoutMs must be a positive integer", "invalid")
  }
  const geckoInit: RequestInit =
    apiKey.length > 0
      ? {
          headers: { "x-cg-demo-api-key": apiKey },
          signal: AbortSignal.timeout(timeoutMs),
        }
      : { signal: AbortSignal.timeout(timeoutMs) }
  const [geckoSettled, binanceSettled] = await Promise.allSettled([
    fetchSource(fetchImpl, COINGECKO_PRICE_URL, geckoInit, "CoinGecko"),
    fetchSource(
      fetchImpl,
      BINANCE_CKBUSDT_URL,
      { signal: AbortSignal.timeout(timeoutMs) },
      "Binance"
    ),
  ])
  const geckoResponse =
    geckoSettled.status === "fulfilled" ? geckoSettled.value : null
  const binanceResponse =
    binanceSettled.status === "fulfilled" ? binanceSettled.value : null
  try {
    if (geckoSettled.status === "rejected") {
      throw geckoSettled.reason
    }
    if (binanceSettled.status === "rejected") {
      throw binanceSettled.reason
    }
    const gecko = readCoinGecko(await readJson(geckoResponse!, "CoinGecko"))
    const binance = readBinance(await readJson(binanceResponse!, "Binance"))
    return verifyTick({
      coingeckoUsd: gecko.usd,
      coingeckoNgn: gecko.ngn,
      coingeckoGhs: gecko.ghs,
      coingeckoKes: gecko.kes,
      coingeckoGbp: gecko.gbp,
      coingeckoEur: gecko.eur,
      binanceCkbUsdt: binance,
      fetchedAt: now,
    })
  } finally {
    void geckoResponse?.body?.cancel().catch(() => undefined)
    void binanceResponse?.body?.cancel().catch(() => undefined)
  }
}

async function fetchSource(
  fetchImpl: PriceFetch,
  url: string,
  init: RequestInit,
  source: string
): Promise<Response> {
  try {
    return await fetchImpl(url, init)
  } catch (error) {
    const detail = error instanceof Error ? error.message : "request failed"
    throw new PriceError(`${source} request failed: ${detail}`, "upstream")
  }
}

async function readJson(response: Response, source: string): Promise<unknown> {
  if (!response.ok) {
    throw new PriceError(
      `${source} returned HTTP ${response.status}`,
      "upstream"
    )
  }
  try {
    return await response.json()
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError")
    ) {
      throw new PriceError(`${source} request timed out`, "upstream")
    }
    throw new PriceError(`${source} returned invalid JSON`, "upstream")
  }
}

function readCoinGecko(body: unknown): {
  usd: number
  ngn: number
  ghs: number
  kes: number
  gbp: number
  eur: number
} {
  const coin = recordField(body, "nervos-network", "CoinGecko")
  return {
    usd: positiveNumber(recordField(coin, "usd", "CoinGecko"), "CoinGecko usd"),
    ngn: positiveNumber(recordField(coin, "ngn", "CoinGecko"), "CoinGecko ngn"),
    ghs: positiveNumber(recordField(coin, "ghs", "CoinGecko"), "CoinGecko ghs"),
    kes: positiveNumber(recordField(coin, "kes", "CoinGecko"), "CoinGecko kes"),
    gbp: positiveNumber(recordField(coin, "gbp", "CoinGecko"), "CoinGecko gbp"),
    eur: positiveNumber(recordField(coin, "eur", "CoinGecko"), "CoinGecko eur"),
  }
}

function readBinance(body: unknown): number {
  if (!isRecord(body)) {
    throw new PriceError("Binance response was not an object", "invalid")
  }
  const symbol = body.symbol
  if (symbol !== "CKBUSDT") {
    throw new PriceError("Binance response was not CKBUSDT", "invalid")
  }
  return positiveDecimal(body.price, "Binance price")
}

function recordField(body: unknown, key: string, source: string): unknown {
  if (!isRecord(body) || !Object.hasOwn(body, key)) {
    throw new PriceError(`${source} response is missing ${key}`, "invalid")
  }
  return body[key]
}

function positiveNumber(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new PriceError(`${label} must be a positive finite number`, "invalid")
  }
  return value
}

function positiveDecimal(value: unknown, label: string): number {
  if (typeof value !== "string") {
    throw new PriceError(
      `${label} must be a positive decimal string`,
      "invalid"
    )
  }
  const trimmed = value.trim()
  if (!/^\d+(?:\.\d+)?$/.test(trimmed)) {
    throw new PriceError(
      `${label} must be a positive decimal string`,
      "invalid"
    )
  }
  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new PriceError(
      `${label} must be a positive decimal string`,
      "invalid"
    )
  }
  return parsed
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
