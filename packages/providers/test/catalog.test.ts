import { describe, expect, test } from "bun:test"

import {
  DATA_VARIATIONS,
  DEFAULT_USD_TO_NGN,
  ELECTRICITY_VARIATIONS,
  ESIM_VARIATIONS,
  GIFT_CARD_VARIATIONS,
  OPERATORS_BY_PRODUCT,
  PRODUCT_CATALOG,
  SANDBOX_PRESETS,
  TV_VARIATIONS,
  operatorLabel,
  variationsForSelection,
} from "../src/catalog.ts"
import {
  ELECTRICITY_NETWORKS,
  ESIM_NETWORKS,
  GIFT_CARD_NETWORKS,
  TELCO_NETWORKS,
  TV_NETWORKS,
} from "../src/types.ts"

describe("canonical variation catalog", () => {
  test("exposes all 17 telco data plans with reconciled storefront codes", () => {
    const allData = TELCO_NETWORKS.flatMap((network) =>
      variationsForSelection("data", network)
    )
    expect(allData).toHaveLength(17)
    expect(DATA_VARIATIONS.mtn?.map((v) => v.code)).toContain("mtn-20gb-5500")
    expect(DATA_VARIATIONS.airtel?.map((v) => v.code)).toContain("airt-5000")
    expect(DATA_VARIATIONS.glo?.map((v) => v.code)).toContain("glo4000")
    for (const plan of allData) {
      expect(plan.sublabel).toBeTruthy()
      expect(plan.amountNgn).toBeGreaterThan(0)
    }
  })

  test("exposes all 18 eSIM plans across all 4 regions", () => {
    const allEsim = ESIM_NETWORKS.flatMap((network) =>
      variationsForSelection("esim", network)
    )
    expect(allEsim).toHaveLength(18)
    expect(ESIM_VARIATIONS["nigeria-esim"]).toHaveLength(5)
    expect(ESIM_VARIATIONS["africa-esim"]).toHaveLength(4)
    expect(ESIM_VARIATIONS["global-esim"]).toHaveLength(5)
    expect(ESIM_VARIATIONS["europe-esim"]).toHaveLength(4)
    for (const plan of allEsim) {
      expect(plan.sublabel).toMatch(/^\$\d+\.\d{2}$/)
      expect(plan.amountNgn).toBeGreaterThan(0)
    }
  })

  test("exposes all 13 TV bouquets with Showmax mobile_only before full", () => {
    const allTv = TV_NETWORKS.flatMap((network) =>
      variationsForSelection("tv", network)
    )
    expect(allTv).toHaveLength(13)
    expect(TV_VARIATIONS.showmax?.map((v) => v.code)).toEqual([
      "mobile_only",
      "full",
    ])
  })

  test("supports both electricity meter options across all 10 discos", () => {
    expect(ELECTRICITY_NETWORKS).toHaveLength(10)
    expect(ELECTRICITY_VARIATIONS.map((v) => v.code)).toEqual([
      "prepaid",
      "postpaid",
    ])
    for (const disco of ELECTRICITY_NETWORKS) {
      const options = variationsForSelection("electricity", disco)
      expect(options).toEqual(ELECTRICITY_VARIATIONS)
      expect(options[0]?.sublabel).toBe("20-digit electricity token")
      expect(options[1]?.sublabel).toBe("Monthly meter bill payment")
      expect(options[0]?.amountNgn).toBeUndefined()
    }
  })

  test("exposes accurate per-brand gift card tiers derived from DEFAULT_USD_TO_NGN", () => {
    expect(DEFAULT_USD_TO_NGN).toBe(1580)
    expect(GIFT_CARD_VARIATIONS.netflix).toBe(GIFT_CARD_VARIATIONS.uber)
    expect(
      variationsForSelection("gift-card", "netflix").map((v) => v.usdFace)
    ).toEqual([15, 25, 50, 100])
    expect(
      variationsForSelection("gift-card", "spotify").map((v) => v.usdFace)
    ).toEqual([10, 30, 60])
    expect(
      variationsForSelection("gift-card", "playstation").map((v) => v.usdFace)
    ).toEqual([10, 25, 50, 100])
    expect(
      variationsForSelection("gift-card", "apple").map((v) => v.usdFace)
    ).toEqual([5, 10, 25, 50, 100])
    expect(
      variationsForSelection("gift-card", "jumia").map((v) => v.code)
    ).toEqual(["ngn-5000", "ngn-10000", "ngn-25000", "ngn-50000"])
    expect(
      variationsForSelection("gift-card", "shoprite").map((v) => v.code)
    ).toEqual(["ngn-5000", "ngn-10000", "ngn-25000", "ngn-50000"])

    for (const brand of GIFT_CARD_NETWORKS) {
      const tiers = variationsForSelection("gift-card", brand)
      expect(tiers.length).toBeGreaterThan(0)
      for (const tier of tiers) {
        if (tier.usdFace !== undefined) {
          expect(tier.amountNgn).toBe(tier.usdFace * DEFAULT_USD_TO_NGN)
        }
      }
    }
  })

  test("covers every operator in OPERATORS_BY_PRODUCT and preserves catalog exports", () => {
    expect(PRODUCT_CATALOG.length).toBe(6)
    expect(SANDBOX_PRESETS.length).toBeGreaterThan(0)
    expect(operatorLabel("mtn")).toBe("MTN Nigeria")

    for (const entry of PRODUCT_CATALOG) {
      const operators = OPERATORS_BY_PRODUCT[entry.id]
      expect(operators.length).toBeGreaterThan(0)
      for (const op of operators) {
        const variations = variationsForSelection(entry.id, op.id)
        if (entry.id === "airtime") {
          expect(variations).toEqual([])
        } else {
          expect(variations.length).toBeGreaterThan(0)
        }
      }
    }
  })
})
