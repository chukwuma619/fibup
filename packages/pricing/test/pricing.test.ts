import { describe, expect, test } from "bun:test"

import {
  COINGECKO_PRICE_URL,
  MAX_CLOCK_SKEW_MS,
  MAX_TICK_AGE_MS,
  PriceError,
  QUOTE_TTL_MS,
  fetchVerifiedTick,
  fromMinorUnits,
  lockCurrencyQuote,
  lockMinorQuote,
  lockQuote,
  toMinorUnits,
  verifyTick,
} from "../src/index.ts"

const FETCHED_AT = new Date("2026-12-07T12:00:00.000Z")

function sources(binanceCkbUsdt: number) {
  return {
    coingeckoUsd: 0.01,
    coingeckoNgn: 15,
    coingeckoGhs: 0.12,
    coingeckoKes: 1.29,
    coingeckoGbp: 0.0079,
    coingeckoEur: 0.0092,
    binanceCkbUsdt,
    fetchedAt: FETCHED_AT,
  }
}

describe("pricing", () => {
  test("verifyTick accepts <= 5% Binance divergence and rejects > 5% or implausible fiat/USD bounds", () => {
    const tick = verifyTick(sources(0.0105))
    expect(tick.ngnPerCkb).toBe(15)
    expect(tick.coingeckoGhs).toBe(0.12)
    expect(tick.coingeckoKes).toBe(1.29)
    expect(tick.coingeckoGbp).toBe(0.0079)
    expect(tick.coingeckoEur).toBe(0.0092)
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

    expect(() =>
      verifyTick({
        ...sources(0.01),
        coingeckoGhs: 50,
      })
    ).toThrow(PriceError)
    expect(() =>
      verifyTick({
        ...sources(0.01),
        coingeckoKes: 50,
      })
    ).toThrow(PriceError)
    expect(() =>
      verifyTick({
        ...sources(0.01),
        coingeckoGbp: 0.5,
      })
    ).toThrow(PriceError)
    expect(() =>
      verifyTick({
        ...sources(0.01),
        coingeckoEur: 0.5,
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

  test("lockCurrencyQuote quotes GHS, KES, GBP, EUR, and USD directly from live CoinGecko rates", () => {
    const tick = sources(0.01)
    const quotedAt = new Date(FETCHED_AT.getTime() + 5_000)

    const ghs = lockCurrencyQuote({
      amount: 12,
      currency: "GHS",
      tick,
      quotedAt,
    })
    // 12 * 1.02 / 0.12 = 102 CKB = 10_200_000_000 shannons
    expect(ghs.fiatPerCkb).toBe(0.12)
    expect(ghs.amountShannons).toBe(10_200_000_000n)
    expect(ghs.amountNgn).toBe(1500)

    const kes = lockCurrencyQuote({
      amount: 129,
      currency: "KES",
      tick,
      quotedAt,
    })
    // 129 * 1.02 / 1.29 = 102 CKB
    expect(kes.fiatPerCkb).toBe(1.29)
    expect(kes.amountShannons).toBe(10_200_000_000n)

    const gbp = lockCurrencyQuote({
      amount: 79,
      currency: "GBP",
      tick,
      quotedAt,
    })
    // 79 * 1.02 / 0.0079 = 10_200 CKB
    expect(gbp.fiatPerCkb).toBe(0.0079)
    expect(gbp.amountShannons).toBe(1_020_000_000_000n)

    const eur = lockCurrencyQuote({
      amount: 92,
      currency: "EUR",
      tick,
      quotedAt,
    })
    // 92 * 1.02 / 0.0092 = 10_200 CKB
    expect(eur.fiatPerCkb).toBe(0.0092)
    expect(eur.amountShannons).toBe(1_020_000_000_000n)

    const usd = lockCurrencyQuote({
      amount: 10,
      currency: "USD",
      tick,
      quotedAt,
    })
    // 10 * 1.02 / 0.01 = 1_020 CKB
    expect(usd.fiatPerCkb).toBe(0.01)
    expect(usd.amountShannons).toBe(102_000_000_000n)
  })

  test("toMinorUnits, fromMinorUnits, and lockMinorQuote preserve fractional currencies and USD cents", () => {
    expect(toMinorUnits(7.5)).toBe(750)
    expect(toMinorUnits(19.99)).toBe(1999)
    expect(fromMinorUnits(750)).toBe(7.5)
    expect(() => toMinorUnits(0)).toThrow(PriceError)
    expect(() => toMinorUnits(-5)).toThrow(PriceError)
    expect(() => toMinorUnits(1.234)).toThrow(PriceError)

    const tick = sources(0.01)
    const quotedAt = new Date(FETCHED_AT.getTime() + 5_000)

    const gbp = lockMinorQuote({
      amountMinor: toMinorUnits(10),
      currency: "GBP",
      tick,
      quotedAt,
    })
    expect(gbp.amountMinor).toBe(1000)
    expect(gbp.feeMinor).toBe(20)
    expect(gbp.amountUsdCents).toBe(1266) // 1000 * 0.01 / 0.0079 = 1265.82 -> 1266

    const esim = lockMinorQuote({
      amountMinor: toMinorUnits(7.5),
      currency: "USD",
      tick,
      quotedAt,
    })
    expect(esim.amountMinor).toBe(750)
    expect(esim.feeMinor).toBe(15)
    expect(esim.amountUsdCents).toBe(750)
    expect(esim.amountShannons).toBe(76_500_000_000n) // 7.65 / 0.01 = 765 CKB

    const ngnMinor = lockMinorQuote({
      amountMinor: toMinorUnits(100),
      currency: "NGN",
      tick: {
        coingeckoUsd: 0.01,
        coingeckoNgn: 20,
        binanceCkbUsdt: 0.01,
        fetchedAt: FETCHED_AT,
      },
      quotedAt,
    })
    const ngnLegacy = lockQuote({
      amountNgn: 100,
      tick: {
        coingeckoUsd: 0.01,
        coingeckoNgn: 20,
        binanceCkbUsdt: 0.01,
        fetchedAt: FETCHED_AT,
      },
      quotedAt,
    })
    expect(ngnMinor.amountShannons).toBe(ngnLegacy.amountShannons)
    expect(ngnMinor.feeMinor).toBe(ngnLegacy.feeNgn * 100)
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

  test("fetchVerifiedTick uses 6-currency CoinGecko + data-api.binance.vision and validates payloads", async () => {
    expect(COINGECKO_PRICE_URL).toContain(
      "vs_currencies=usd,ngn,ghs,kes,gbp,eur"
    )
    const seenUrls: string[] = []
    const seenHeaders: Array<Record<string, string> | undefined> = []
    const mockFetch = async (url: string, init?: RequestInit) => {
      seenUrls.push(url)
      if (url.includes("coingecko.com")) {
        seenHeaders.push(init?.headers as Record<string, string> | undefined)
        return new Response(
          JSON.stringify({
            "nervos-network": {
              usd: 0.002,
              ngn: 3.0,
              ghs: 0.024,
              kes: 0.258,
              gbp: 0.00158,
              eur: 0.00184,
            },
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
    expect(publicTick.coingeckoGhs).toBe(0.024)
    expect(publicTick.coingeckoKes).toBe(0.258)
    expect(publicTick.coingeckoGbp).toBe(0.00158)
    expect(publicTick.coingeckoEur).toBe(0.00184)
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
              JSON.stringify({
                "nervos-network": {
                  usd: 16,
                  ngn: 25280,
                  ghs: 192,
                  kes: 2064,
                  gbp: 12.64,
                  eur: 14.72,
                },
              }),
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
