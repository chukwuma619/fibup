import { PriceError } from "./errors.ts"
import { verifyTick } from "./math.ts"
import type { VerifiedTick } from "./types.ts"

export const COINGECKO_PRICE_URL =
  "https://api.coingecko.com/api/v3/simple/price?ids=nervos-network&vs_currencies=usd,ngn"

export const BINANCE_CKBUSDT_URL =
  "https://api.binance.com/api/v3/ticker/price?symbol=CKBUSDT"

export type PriceFetch = (url: string, init?: RequestInit) => Promise<Response>

export async function fetchVerifiedTick(input: {
  apiKey: string
  fetchImpl?: PriceFetch
  now?: Date
}): Promise<VerifiedTick> {
  const apiKey = input.apiKey.trim()
  if (apiKey.length === 0) {
    throw new PriceError("CoinGecko API key is required", "invalid")
  }
  const fetchImpl = input.fetchImpl ?? fetch
  const now = input.now ?? new Date()
  const [geckoResponse, binanceResponse] = await Promise.all([
    fetchImpl(COINGECKO_PRICE_URL, {
      headers: { "x-cg-demo-api-key": apiKey },
    }),
    fetchImpl(BINANCE_CKBUSDT_URL),
  ])
  const gecko = readCoinGecko(await readJson(geckoResponse, "CoinGecko"))
  const binance = readBinance(await readJson(binanceResponse, "Binance"))
  return verifyTick({
    coingeckoUsd: gecko.usd,
    coingeckoNgn: gecko.ngn,
    binanceCkbUsdt: binance,
    fetchedAt: now,
  })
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
  } catch {
    throw new PriceError(`${source} returned invalid JSON`, "upstream")
  }
}

function readCoinGecko(body: unknown): { usd: number; ngn: number } {
  const coin = recordField(body, "nervos-network", "CoinGecko")
  return {
    usd: positiveNumber(recordField(coin, "usd", "CoinGecko"), "CoinGecko usd"),
    ngn: positiveNumber(recordField(coin, "ngn", "CoinGecko"), "CoinGecko ngn"),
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
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new PriceError(
      `${label} must be a positive decimal string`,
      "invalid"
    )
  }
  const parsed = Number(value)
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
