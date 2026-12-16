import { describe, expect, test } from "bun:test"
import { ProviderError } from "@workspace/providers"
import { FIAT_CURRENCIES, isFiatCurrency } from "@workspace/providers/types"

import { isCurrency } from "@/lib/markets"
import {
  createdOrderResponse,
  errorResponse,
  parseQuoteOrderInput,
  requireCurrency,
} from "@/lib/orders-api"
import { formatShannonsToCkb, type SerializedOrder } from "@/lib/serialize"

describe("formatShannonsToCkb", () => {
  test("truncates by default and rounds when round is enabled on boundary values", () => {
    expect(formatShannonsToCkb(100_005_000n)).toBe("1")
    expect(formatShannonsToCkb(100_005_000n, { round: false })).toBe("1")
    expect(formatShannonsToCkb(100_005_000n, { round: true })).toBe("1.0001")

    expect(formatShannonsToCkb(100_004_999n)).toBe("1")
    expect(formatShannonsToCkb(100_004_999n, { round: true })).toBe("1")

    expect(formatShannonsToCkb(199_995_000n)).toBe("1.9999")
    expect(formatShannonsToCkb(199_995_000n, { round: true })).toBe("2")

    expect(formatShannonsToCkb(1_234_567_895_000n)).toBe("12,345.6789")
    expect(formatShannonsToCkb(1_234_567_895_000n, { round: true })).toBe(
      "12,345.679"
    )

    expect(formatShannonsToCkb(0n)).toBe("0")
    expect(formatShannonsToCkb(0n, { round: true })).toBe("0")

    expect(formatShannonsToCkb("100005000")).toBe("1")
    expect(formatShannonsToCkb("100005000", { round: true })).toBe("1.0001")
  })
})

describe("orders-api helpers", () => {
  test("parseQuoteOrderInput coerces required and optional fields identically", () => {
    expect(
      parseQuoteOrderInput({
        product: "airtime",
        network: "mtn",
        recipient: "08011111111",
        variationCode: "mtn-1gb",
        amount: "500",
        currency: "NGN",
        deliverInMinutes: "15",
      })
    ).toEqual({
      product: "airtime",
      network: "mtn",
      recipient: "08011111111",
      variationCode: "mtn-1gb",
      amount: 500,
      currency: "NGN",
      deliverInMinutes: 15,
    })

    expect(
      parseQuoteOrderInput({
        variationCode: 123,
        amount: 1000,
        deliverInMinutes: null,
      })
    ).toEqual({
      product: "",
      network: "",
      recipient: "",
      variationCode: undefined,
      amount: 1000,
      currency: "",
      deliverInMinutes: undefined,
    })
  })

  test("createdOrderResponse returns 201 Created with order, capabilityToken, and encoded orderUrl", async () => {
    const serialized = { id: "ord_123" } as SerializedOrder
    const response = createdOrderResponse({
      order: { id: "ord_123" },
      capabilityToken: "tok+a/b=c",
      serialized,
    })

    expect(response.status).toBe(201)
    expect(response.headers.get("cache-control")).toBe("no-store")
    expect(await response.json()).toEqual({
      order: serialized,
      capabilityToken: "tok+a/b=c",
      orderUrl: "/orders/ord_123?token=tok%2Ba%2Fb%3Dc",
    })
  })

  test("requireCurrency accepts supported fiat currencies and rejects invalid values with 400", async () => {
    for (const currency of FIAT_CURRENCIES) {
      expect(requireCurrency(currency)).toBe(currency)
    }

    let caught: unknown
    try {
      requireCurrency("BTC")
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(ProviderError)
    expect((caught as ProviderError).message).toBe(
      "currency must be NGN, GHS, KES, GBP, EUR, or USD"
    )

    const response = errorResponse(caught)
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({
      error: "currency must be NGN, GHS, KES, GBP, EUR, or USD",
    })
  })

  test("markets.isCurrency re-exports providers.isFiatCurrency directly", () => {
    expect(isCurrency).toBe(isFiatCurrency)
    expect(isCurrency("NGN")).toBe(true)
    expect(isCurrency("BTC")).toBe(false)
    expect(isCurrency(null)).toBe(false)
    expect(isCurrency(undefined)).toBe(false)
  })
})
