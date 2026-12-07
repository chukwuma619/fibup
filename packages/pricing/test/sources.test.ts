import { describe, expect, test } from "bun:test"

import { PriceError } from "../src/errors.ts"
import {
  BINANCE_CKBUSDT_URL,
  COINGECKO_PRICE_URL,
  fetchVerifiedTick,
} from "../src/sources.ts"

const NOW = new Date("2026-12-07T12:00:00.000Z")

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}

function prices() {
  return {
    coingecko: { "nervos-network": { usd: 20, ngn: 2000 } },
    binance: { symbol: "CKBUSDT", price: "20.5" },
  }
}

describe("fetchVerifiedTick", () => {
  test("reads both sources and sends the demo API key only to CoinGecko", async () => {
    const requests: { url: string; init?: RequestInit }[] = []
    const tick = await fetchVerifiedTick({
      apiKey: " demo-key ",
      now: NOW,
      fetchImpl: async (url, init) => {
        requests.push({ url, init })
        if (url === COINGECKO_PRICE_URL) return jsonResponse(prices().coingecko)
        if (url === BINANCE_CKBUSDT_URL) return jsonResponse(prices().binance)
        return jsonResponse({}, 404)
      },
    })

    expect(tick.coingeckoNgn).toBe(2000)
    expect(tick.binanceCkbUsdt).toBe(20.5)
    expect(tick.impliedBinanceNgn).toBe(2050)
    expect(tick.fetchedAt).toEqual(NOW)
    expect(requests.map((request) => request.url).sort()).toEqual(
      [BINANCE_CKBUSDT_URL, COINGECKO_PRICE_URL].sort()
    )
    const gecko = requests.find(
      (request) => request.url === COINGECKO_PRICE_URL
    )
    const binance = requests.find(
      (request) => request.url === BINANCE_CKBUSDT_URL
    )
    expect(new Headers(gecko?.init?.headers).get("x-cg-demo-api-key")).toBe(
      "demo-key"
    )
    expect(binance?.init?.headers).toBeUndefined()
  })

  test("does not call the network when the API key is blank", async () => {
    let calls = 0
    await expect(
      fetchVerifiedTick({
        apiKey: " ",
        fetchImpl: async () => {
          calls += 1
          return jsonResponse({})
        },
      })
    ).rejects.toThrow(PriceError)
    expect(calls).toBe(0)
  })

  test("reports an upstream HTTP failure", async () => {
    await expect(
      fetchVerifiedTick({
        apiKey: "demo-key",
        now: NOW,
        fetchImpl: async (url) => {
          if (url === BINANCE_CKBUSDT_URL) return jsonResponse({}, 451)
          return jsonResponse(prices().coingecko)
        },
      })
    ).rejects.toMatchObject({
      code: "upstream",
      message: "Binance returned HTTP 451",
    })
  })

  test("rejects a Binance payload for a different symbol", async () => {
    await expect(
      fetchVerifiedTick({
        apiKey: "demo-key",
        now: NOW,
        fetchImpl: async (url) => {
          if (url === COINGECKO_PRICE_URL)
            return jsonResponse(prices().coingecko)
          return jsonResponse({ symbol: "BTCUSDT", price: "20" })
        },
      })
    ).rejects.toMatchObject({ code: "invalid" })
  })
})
