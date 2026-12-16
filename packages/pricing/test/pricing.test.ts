import { describe, expect, test } from "bun:test"

import {
  MAX_CLOCK_SKEW_MS,
  MAX_TICK_AGE_MS,
  PriceError,
  QUOTE_TTL_MS,
  fetchVerifiedTick,
  lockQuote,
  verifyTick,
} from "../src/index.ts"

const FETCHED_AT = new Date("2026-12-07T12:00:00.000Z")

function sources(binanceCkbUsdt: number) {
  return {
    coingeckoUsd: 0.01,
    coingeckoNgn: 15,
    binanceCkbUsdt,
    fetchedAt: FETCHED_AT,
  }
}

describe("pricing", () => {
  test("verifyTick accepts <= 5% Binance divergence and rejects > 5% or implausible NGN/USD", () => {
    const tick = verifyTick(sources(0.0105))
    expect(tick.ngnPerCkb).toBe(15)
    expect(tick.impliedBinanceNgn).toBe(15.75)
    expect(tick.rateLabel).toBe("mainnet")

    expect(() => verifyTick(sources(0.011))).toThrow(PriceError)
    try {
      verifyTick(sources(0.011))
    } catch (error) {
      expect(error).toBeInstanceOf(PriceError)
      expect((error as PriceError).code).toBe("divergence")
    }

    expect(() =>
      verifyTick({
        coingeckoUsd: 0.01,
        coingeckoNgn: 500,
        binanceCkbUsdt: 0.01,
        fetchedAt: FETCHED_AT,
      })
    ).toThrow(PriceError)
  })

  test("lockQuote adds 2% spread, rounds shannons up, and rejects ticks older than the cache window", () => {
    const quotedAt = new Date(FETCHED_AT.getTime() + 30_000)
    const quote = lockQuote({
      amountNgn: 100,
      tick: {
        coingeckoUsd: 0.01,
        coingeckoNgn: 20,
        binanceCkbUsdt: 0.01,
        fetchedAt: FETCHED_AT,
      },
      quotedAt,
    })
    expect(quote.feeNgn).toBe(2)
    expect(quote.amountShannons).toBe(510_000_000n)
    expect(quote.quoteExpiresAt.getTime() - quotedAt.getTime()).toBe(
      QUOTE_TTL_MS
    )

    const fractional = lockQuote({
      amountNgn: 1,
      tick: {
        coingeckoUsd: 0.002,
        coingeckoNgn: 3,
        binanceCkbUsdt: 0.002,
        fetchedAt: FETCHED_AT,
      },
      quotedAt: FETCHED_AT,
      spread: 0.02,
    })
    expect(fractional.feeNgn).toBe(1)
    expect(fractional.amountShannons).toBe(66_666_667n)

    const cachedAt = new Date(FETCHED_AT.getTime() + 6 * 60 * 1000)
    const cached = lockQuote({
      amountNgn: 100,
      tick: sources(0.01),
      quotedAt: cachedAt,
    })
    expect(cached.feeNgn).toBe(2)

    const staleAt = new Date(FETCHED_AT.getTime() + MAX_TICK_AGE_MS + 1)
    try {
      lockQuote({ amountNgn: 100, tick: sources(0.01), quotedAt: staleAt })
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(PriceError)
      expect((error as PriceError).code).toBe("stale")
    }
  })

  test("lockQuote tolerates <= 5s clock skew and rejects larger future ticks", () => {
    const tolerated = lockQuote({
      amountNgn: 100,
      tick: sources(0.01),
      quotedAt: new Date(FETCHED_AT.getTime() - MAX_CLOCK_SKEW_MS),
    })
    expect(tolerated.amountNgn).toBe(100)

    expect(() =>
      lockQuote({
        amountNgn: 100,
        tick: sources(0.01),
        quotedAt: new Date(FETCHED_AT.getTime() - MAX_CLOCK_SKEW_MS - 1),
      })
    ).toThrow("after the quote time")
  })

  test("fetchVerifiedTick uses data-api.binance.vision, cancels body on partial failure, and rejects non-decimal price strings", async () => {
    const seenUrls: string[] = []
    const seenHeaders: Array<Record<string, string> | undefined> = []
    const mockFetch = async (url: string, init?: RequestInit) => {
      seenUrls.push(url)
      if (url.includes("coingecko.com")) {
        seenHeaders.push(init?.headers as Record<string, string> | undefined)
        return new Response(
          JSON.stringify({
            "nervos-network": { usd: 0.002, ngn: 3.0 },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
      }
      return new Response(
        JSON.stringify({ symbol: "CKBUSDT", price: "0.00201" }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    }

    const publicTick = await fetchVerifiedTick({
      fetchImpl: mockFetch,
      now: FETCHED_AT,
    })
    expect(publicTick.coingeckoUsd).toBe(0.002)
    expect(publicTick.ngnPerCkb).toBe(3.0)
    expect(seenHeaders[0]).toBeUndefined()
    expect(seenUrls.some((u) => u.includes("data-api.binance.vision"))).toBe(
      true
    )

    await fetchVerifiedTick({
      apiKey: "CG-test-key",
      fetchImpl: mockFetch,
      now: FETCHED_AT,
    })
    expect(seenHeaders[1]?.["x-cg-demo-api-key"]).toBe("CG-test-key")

    let cancelled = false
    await expect(
      fetchVerifiedTick({
        now: FETCHED_AT,
        fetchImpl: async (url) => {
          if (url.includes("coingecko.com")) {
            const stream = new ReadableStream({
              cancel() {
                cancelled = true
              },
            })
            return new Response(stream, { status: 200 })
          }
          throw new Error("network down")
        },
      })
    ).rejects.toThrow("Binance request failed")
    expect(cancelled).toBe(true)

    await expect(
      fetchVerifiedTick({
        now: FETCHED_AT,
        fetchImpl: async (url) => {
          if (url.includes("coingecko.com")) {
            return new Response(
              JSON.stringify({ "nervos-network": { usd: 16, ngn: 25280 } }),
              { status: 200 }
            )
          }
          return new Response(
            JSON.stringify({ symbol: "CKBUSDT", price: "0x10" }),
            { status: 200 }
          )
        },
      })
    ).rejects.toThrow("positive decimal string")
  })
})
