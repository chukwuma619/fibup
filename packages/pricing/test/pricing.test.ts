import { describe, expect, test } from "bun:test"

import {
  MAX_CLOCK_SKEW_MS,
  MAX_TICK_AGE_MS,
  PriceError,
  QUOTE_TTL_MS,
  lockQuote,
  verifyTick,
} from "../src/index.ts"

const FETCHED_AT = new Date("2026-12-07T12:00:00.000Z")

function sources(binanceCkbUsdt: number) {
  return {
    coingeckoUsd: 20,
    coingeckoNgn: 2000,
    binanceCkbUsdt,
    fetchedAt: FETCHED_AT,
  }
}

describe("pricing", () => {
  test("verifyTick accepts <= 5% Binance divergence and rejects > 5%", () => {
    const tick = verifyTick(sources(21))
    expect(tick.ngnPerCkb).toBe(2000)
    expect(tick.impliedBinanceNgn).toBe(2100)
    expect(tick.rateLabel).toBe("mainnet")

    expect(() => verifyTick(sources(22))).toThrow(PriceError)
    try {
      verifyTick(sources(22))
    } catch (error) {
      expect(error).toBeInstanceOf(PriceError)
      expect((error as PriceError).code).toBe("divergence")
    }
  })

  test("lockQuote adds 2% spread, rounds shannons up, and rejects ticks older than the cache window", () => {
    const quotedAt = new Date(FETCHED_AT.getTime() + 30_000)
    const quote = lockQuote({
      amountNgn: 100,
      tick: sources(20),
      quotedAt,
    })
    expect(quote.feeNgn).toBe(2)
    expect(quote.amountShannons).toBe(5_100_000n)
    expect(quote.quoteExpiresAt.getTime() - quotedAt.getTime()).toBe(
      QUOTE_TTL_MS
    )

    const fractional = lockQuote({
      amountNgn: 1,
      tick: { ...sources(20), coingeckoNgn: 3 },
      quotedAt: FETCHED_AT,
      spread: 0.02,
    })
    expect(fractional.feeNgn).toBe(1)
    expect(fractional.amountShannons).toBe(66_666_667n)

    const cachedAt = new Date(FETCHED_AT.getTime() + 6 * 60 * 1000)
    const cached = lockQuote({
      amountNgn: 100,
      tick: sources(20),
      quotedAt: cachedAt,
    })
    expect(cached.feeNgn).toBe(2)

    const staleAt = new Date(FETCHED_AT.getTime() + MAX_TICK_AGE_MS + 1)
    try {
      lockQuote({ amountNgn: 100, tick: sources(20), quotedAt: staleAt })
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(PriceError)
      expect((error as PriceError).code).toBe("stale")
    }
  })

  test("lockQuote tolerates <= 5s clock skew and rejects larger future ticks", () => {
    const tolerated = lockQuote({
      amountNgn: 100,
      tick: sources(20),
      quotedAt: new Date(FETCHED_AT.getTime() - MAX_CLOCK_SKEW_MS),
    })
    expect(tolerated.amountNgn).toBe(100)

    expect(() =>
      lockQuote({
        amountNgn: 100,
        tick: sources(20),
        quotedAt: new Date(FETCHED_AT.getTime() - MAX_CLOCK_SKEW_MS - 1),
      })
    ).toThrow("after the quote time")
  })
})
