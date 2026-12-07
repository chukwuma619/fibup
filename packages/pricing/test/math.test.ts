import { describe, expect, test } from "bun:test"

import { PriceError } from "../src/errors.ts"
import { lockQuote, shouldRefetchPrice, verifyTick } from "../src/math.ts"
import { PRICE_CACHE_MS, QUOTE_TTL_MS } from "../src/types.ts"

const FETCHED_AT = new Date("2026-12-07T12:00:00.000Z")

function sources(binanceCkbUsdt: number) {
  return {
    coingeckoUsd: 20,
    coingeckoNgn: 2000,
    binanceCkbUsdt,
    fetchedAt: FETCHED_AT,
  }
}

describe("verifyTick", () => {
  test("accepts a 5% Binance difference and keeps the CoinGecko naira rate", () => {
    const tick = verifyTick(sources(21))

    expect(tick.ngnPerCkb).toBe(2000)
    expect(tick.impliedBinanceNgn).toBe(2100)
    expect(tick.rateLabel).toBe("mainnet")
    expect(tick.coingeckoUsd).toBe(20)
    expect(tick.binanceCkbUsdt).toBe(21)
  })

  test("rejects a difference above 5%", () => {
    expect(() => verifyTick(sources(22))).toThrow(PriceError)
    try {
      verifyTick(sources(22))
    } catch (error) {
      expect(error).toBeInstanceOf(PriceError)
      expect((error as PriceError).code).toBe("divergence")
    }
  })

  test("rejects a non-positive rate", () => {
    expect(() => verifyTick({ ...sources(20), coingeckoNgn: 0 })).toThrow(
      "coingeckoNgn"
    )
  })
})

describe("lockQuote", () => {
  test("adds a 2% fee and rounds the shannons up", () => {
    const quotedAt = new Date(FETCHED_AT.getTime() + 30_000)
    const quote = lockQuote({
      amountNgn: 100,
      tick: sources(20),
      quotedAt,
    })

    expect(quote.feeNgn).toBe(2)
    expect(quote.spread).toBe(0.02)
    expect(quote.ngnPerCkb).toBe(2000)
    expect(quote.amountShannons).toBe(5_100_000n)
    expect(quote.quoteExpiresAt.getTime() - quotedAt.getTime()).toBe(
      QUOTE_TTL_MS
    )
    expect(quote.rateLabel).toBe("mainnet")
  })

  test("rounds a fractional CKB amount up to the next shannon", () => {
    const quote = lockQuote({
      amountNgn: 1,
      tick: { ...sources(20), coingeckoNgn: 3 },
      quotedAt: FETCHED_AT,
      spread: 0.02,
    })

    expect(quote.feeNgn).toBe(1)
    expect(quote.amountShannons).toBe(66_666_667n)
  })

  test("refuses a tick older than 5 minutes", () => {
    const quotedAt = new Date(FETCHED_AT.getTime() + 5 * 60 * 1000 + 1)
    expect(() =>
      lockQuote({ amountNgn: 100, tick: sources(20), quotedAt })
    ).toThrow(PriceError)
    try {
      lockQuote({ amountNgn: 100, tick: sources(20), quotedAt })
    } catch (error) {
      expect((error as PriceError).code).toBe("stale")
    }
  })

  test("still quotes a tick that is exactly 5 minutes old", () => {
    const quote = lockQuote({
      amountNgn: 50,
      tick: sources(20),
      quotedAt: new Date(FETCHED_AT.getTime() + 5 * 60 * 1000),
    })
    expect(quote.feeNgn).toBe(1)
  })
})

describe("shouldRefetchPrice", () => {
  test("keeps a tick inside the 60 second cache", () => {
    const now = new Date(FETCHED_AT.getTime() + PRICE_CACHE_MS - 1)
    expect(shouldRefetchPrice(FETCHED_AT, now)).toBe(false)
  })

  test("refetches once the tick is 60 seconds old", () => {
    const now = new Date(FETCHED_AT.getTime() + PRICE_CACHE_MS)
    expect(shouldRefetchPrice(FETCHED_AT, now)).toBe(true)
  })
})
