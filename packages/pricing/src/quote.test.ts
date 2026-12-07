import { describe, expect, test } from "bun:test"

import { PricingUnavailable } from "./errors.js"
import {
  BINANCE_CKBUSDT_URL,
  COINGECKO_PRICE_URL,
  quoteCkb,
  _resetPriceCacheForTests,
} from "./quote.js"
import { PRICE_CACHE_TTL_MS, PRICE_STALE_MS, QUOTE_TTL_MS } from "./types.js"
import type { PriceTick } from "./types.js"

const NOW = 1_700_000_000_000
const COINGECKO = {
  "nervos-network": { usd: 0.00172858, ngn: 2.34 },
}
const BINANCE = { symbol: "CKBUSDT", price: "0.001707" }

describe("quoteCkb", () => {
  test("quotes ₦1000 from CoinGecko NGN after the Binance cross-check", async () => {
    const calls: string[] = []
    await withFetch(
      async (url, init) => {
        calls.push(String(url))
        expect(header(init, "Accept")).toBe("application/json")
        expect(init?.signal).toBeInstanceOf(AbortSignal)
        return jsonResponse(bodyFor(String(url)))
      },
      async () => {
        const quote = await quoteCkb({ amountNgn: 1000, now: NOW })
        const implied = 0.001707 * (2.34 / 0.00172858)

        expect(calls).toEqual([COINGECKO_PRICE_URL, BINANCE_CKBUSDT_URL])
        expect(quote.amountShannons).toBe(43589743590n)
        expect(quote.feeNgn).toBe(0)
        expect(quote.spread).toBe(0.02)
        expect(quote.ngnPerCkb).toBe(2.34)
        expect(quote.quotedAtMainnetPrice).toBe(true)
        expect(quote.sources).toEqual({
          coingeckoUsd: 0.00172858,
          coingeckoNgn: 2.34,
          binanceCkbUsdt: 0.001707,
          impliedBinanceNgn: implied,
        })
        expect(Date.parse(quote.pricedAt)).toBe(NOW)
        expect(
          Date.parse(quote.quoteExpiresAt) - Date.parse(quote.pricedAt)
        ).toBe(QUOTE_TTL_MS)
      }
    )
  })

  test("reuses a tick for 60 seconds", async () => {
    let calls = 0
    await withFetch(
      async (url) => {
        calls += 1
        return jsonResponse(bodyFor(String(url)))
      },
      async () => {
        await quoteCkb({ amountNgn: 1000, now: NOW })
        await quoteCkb({ amountNgn: 1000, now: NOW })
        await quoteCkb({ amountNgn: 1000, now: NOW + PRICE_CACHE_TTL_MS - 1 })
        expect(calls).toBe(2)
      }
    )
  })

  test("does not fall back to a tick older than 60 seconds when refetch fails", async () => {
    let allow = true
    await withFetch(
      async (url) => {
        if (!allow) throw new Error("network down")
        return jsonResponse(bodyFor(String(url)))
      },
      async () => {
        await quoteCkb({ amountNgn: 1000, now: NOW })
        allow = false
        await expectUnavailable(
          quoteCkb({ amountNgn: 1000, now: NOW + PRICE_CACHE_TTL_MS })
        )
      }
    )
  })

  test("rejects a Binance book more than 5% from CoinGecko NGN", async () => {
    await withFetch(
      async (url) => {
        const href = String(url)
        if (href === BINANCE_CKBUSDT_URL) {
          return jsonResponse({ symbol: "CKBUSDT", price: "0.001" })
        }
        return jsonResponse(COINGECKO)
      },
      async () => {
        await expectUnavailable(quoteCkb({ amountNgn: 1000, now: NOW }))
      }
    )
  })

  test("turns HTTP, network, and payload failures into PricingUnavailable", async () => {
    await withFetch(
      async (url) => {
        if (String(url) === COINGECKO_PRICE_URL) {
          return jsonResponse({ error: "down" }, 500)
        }
        return jsonResponse(BINANCE)
      },
      async () => {
        await expectUnavailable(quoteCkb({ amountNgn: 1000, now: NOW }))
      }
    )

    await withFetch(
      async () => {
        throw new TypeError("network down")
      },
      async () => {
        await expectUnavailable(quoteCkb({ amountNgn: 1000, now: NOW }))
      }
    )

    await withFetch(
      async (url) => {
        if (String(url) === COINGECKO_PRICE_URL) {
          return jsonResponse({ "nervos-network": { usd: 0.00172858 } })
        }
        return jsonResponse(BINANCE)
      },
      async () => {
        await expectUnavailable(quoteCkb({ amountNgn: 1000, now: NOW }))
      }
    )

    await withFetch(
      async (url) => {
        if (String(url) === BINANCE_CKBUSDT_URL) {
          return jsonResponse({ symbol: "CKBUSDT", price: "0" })
        }
        return jsonResponse(COINGECKO)
      },
      async () => {
        await expectUnavailable(quoteCkb({ amountNgn: 1000, now: NOW }))
      }
    )
  })

  test("does not quote an injected tick older than 5 minutes", async () => {
    const stale: PriceTick = {
      coingeckoUsd: 0.00172858,
      coingeckoNgn: 2.34,
      binanceCkbUsdt: 0.001707,
      impliedBinanceNgn: 0.001707 * (2.34 / 0.00172858),
      fetchedAt: NOW,
    }
    const refreshed = {
      "nervos-network": { usd: 0.002, ngn: 3 },
    }

    await withFetch(
      async () => {
        throw new Error("network down")
      },
      async () => {
        _resetPriceCacheForTests(stale)
        await expectUnavailable(
          quoteCkb({ amountNgn: 1000, now: NOW + PRICE_STALE_MS + 1 })
        )
      }
    )

    await withFetch(
      async (url) => {
        if (String(url) === COINGECKO_PRICE_URL) return jsonResponse(refreshed)
        return jsonResponse({ symbol: "CKBUSDT", price: "0.002" })
      },
      async () => {
        _resetPriceCacheForTests(stale)
        const quote = await quoteCkb({
          amountNgn: 1000,
          now: NOW + PRICE_STALE_MS + 1,
        })
        expect(quote.ngnPerCkb).toBe(3)
        expect(quote.amountShannons).not.toBe(43589743590n)
      }
    )
  })

  test("rejects a zero or fractional naira amount before fetching", async () => {
    let calls = 0
    await withFetch(
      async () => {
        calls += 1
        throw new Error("unexpected network")
      },
      async () => {
        await expectInputError(
          quoteCkb({ amountNgn: 0, now: NOW }),
          /amountNgn/
        )
        await expectInputError(
          quoteCkb({ amountNgn: 10.5, now: NOW }),
          /amountNgn/
        )
        expect(calls).toBe(0)
      }
    )
  })
})

function bodyFor(url: string): unknown {
  if (url === COINGECKO_PRICE_URL) return COINGECKO
  if (url === BINANCE_CKBUSDT_URL) return BINANCE
  throw new Error(`unexpected url ${url}`)
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}

function header(init: RequestInit | undefined, name: string): string | null {
  const headers = new Headers(init?.headers)
  return headers.get(name)
}

async function withFetch(
  impl: typeof fetch,
  run: () => Promise<void>
): Promise<void> {
  const original = globalThis.fetch
  globalThis.fetch = impl
  try {
    await run()
  } finally {
    globalThis.fetch = original
    _resetPriceCacheForTests()
  }
}

async function expectUnavailable(promise: Promise<unknown>): Promise<void> {
  try {
    await promise
    throw new Error("expected PricingUnavailable")
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "expected PricingUnavailable"
    ) {
      throw error
    }
    expect(error).toBeInstanceOf(PricingUnavailable)
    expect(error).not.toBeInstanceOf(TypeError)
  }
}

async function expectInputError(
  promise: Promise<unknown>,
  pattern: RegExp
): Promise<void> {
  try {
    await promise
    throw new Error("expected input error")
  } catch (error) {
    if (error instanceof Error && error.message === "expected input error") {
      throw error
    }
    expect(error instanceof PricingUnavailable).toBe(false)
    expect(error instanceof Error && pattern.test(error.message)).toBe(true)
  }
}
