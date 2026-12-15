import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, test } from "node:test"

import {
  LEGACY_NETWORK_SLUG_MAP,
  PRODUCT_MARKET_BY_SLUG,
  detectCarrierSummary,
  isSlugAvailableInCountry,
  productMarket,
  resolveSlugFromLegacyQuery,
} from "../lib/catalog-index"
import { COUNTRY_CODES } from "../lib/markets"
import {
  STORE_PRODUCTS,
  detectCarrier,
  getProductBySlug,
  productAvailableIn,
} from "../lib/store-catalog"

const WEB_ROOT = path.resolve(import.meta.dirname, "..")

describe("catalog-index parity", () => {
  test("PRODUCT_MARKET_BY_SLUG matches every entry in STORE_PRODUCTS with no drift", () => {
    const expected: Record<string, string> = {}
    for (const product of STORE_PRODUCTS) {
      expected[product.slug] = productMarket(product)
    }

    assert.deepEqual(PRODUCT_MARKET_BY_SLUG, expected)
    assert.equal(
      Object.keys(PRODUCT_MARKET_BY_SLUG).length,
      STORE_PRODUCTS.length
    )
  })

  test("isSlugAvailableInCountry matches getProductBySlug + productAvailableIn for all slugs and countries", () => {
    for (const country of COUNTRY_CODES) {
      for (const product of STORE_PRODUCTS) {
        assert.equal(
          isSlugAvailableInCountry(product.slug, country),
          productAvailableIn(product, country),
          `mismatch for slug=${product.slug} country=${country}`
        )
      }
      assert.equal(
        isSlugAvailableInCountry("nonexistent-product", country),
        false
      )
      assert.equal(isSlugAvailableInCountry("toString", country), false)
      assert.equal(isSlugAvailableInCountry("constructor", country), false)
    }
  })

  test("LEGACY_NETWORK_SLUG_MAP and resolveSlugFromLegacyQuery match STORE_PRODUCTS backendNetwork lookup", () => {
    const expectedNetworkMap: Record<string, string> = {}
    for (const product of STORE_PRODUCTS) {
      if (
        product.backendNetwork &&
        !(product.backendNetwork in expectedNetworkMap)
      ) {
        expectedNetworkMap[product.backendNetwork] = product.slug
      }
    }

    assert.deepEqual(LEGACY_NETWORK_SLUG_MAP, expectedNetworkMap)

    for (const [network, expectedSlug] of Object.entries(expectedNetworkMap)) {
      assert.equal(
        resolveSlugFromLegacyQuery(undefined, network),
        expectedSlug,
        `mismatch for network=${network}`
      )
    }

    assert.equal(resolveSlugFromLegacyQuery("airtime"), "mtn-nigeria")
    assert.equal(resolveSlugFromLegacyQuery("data"), "mtn-nigeria")
    assert.equal(resolveSlugFromLegacyQuery("electricity"), "ikeja-electric")
    assert.equal(resolveSlugFromLegacyQuery("tv"), "dstv")
    assert.equal(resolveSlugFromLegacyQuery("esim"), "esim-nigeria")
    assert.equal(resolveSlugFromLegacyQuery("gift-card"), "amazon")
    assert.equal(resolveSlugFromLegacyQuery(undefined, "toString"), null)
    assert.equal(resolveSlugFromLegacyQuery(), null)
  })

  test("detectCarrierSummary matches detectCarrier across all supported country prefixes", () => {
    const samples: Array<readonly [(typeof COUNTRY_CODES)[number], string]> = [
      ["ng", "08031234567"],
      ["ng", "08021234567"],
      ["ng", "08051234567"],
      ["ng", "08091234567"],
      ["ng", "+2348021234567"],
      ["ng", "08001234567"],
      ["gh", "0241234567"],
      ["gh", "0201234567"],
      ["gh", "0261234567"],
      ["gh", "+233241234567"],
      ["ke", "0712345678"],
      ["ke", "0732345678"],
      ["ke", "+254712345678"],
      ["gb", "07123456789"],
      ["fr", "0612345678"],
    ]

    for (const [country, phone] of samples) {
      const summary = detectCarrierSummary(country, phone)
      const full = detectCarrier(country, phone)
      if (!full) {
        assert.equal(summary, null, `expected null for ${country} ${phone}`)
      } else {
        assert.deepEqual(summary, {
          slug: full.slug,
          name: full.name,
          shortName: full.shortName,
        })
        const resolved = getProductBySlug(summary.slug)
        assert.ok(resolved)
        assert.equal(summary.name, resolved.name)
        assert.equal(summary.shortName, resolved.shortName)
      }
    }
  })
})

describe("catalog-index client bundle guardrails", () => {
  test("catalog-index modules do not import from store-catalog or market-catalog", () => {
    const indexModules = [
      "lib/catalog-index.ts",
      "lib/catalog-slugs.ts",
      "lib/catalog-legacy.ts",
      "lib/catalog-helpers.ts",
    ]
    for (const relPath of indexModules) {
      const source = readFileSync(path.join(WEB_ROOT, relPath), "utf8")
      assert.doesNotMatch(
        source,
        /from\s+["'][^"']*store-catalog["']/,
        `${relPath} must not import from store-catalog`
      )
      assert.doesNotMatch(
        source,
        /from\s+["'][^"']*market-catalog["']/,
        `${relPath} must not import from market-catalog`
      )
    }
  })

  test("client components do not import runtime values from store-catalog or market-catalog", () => {
    const protectedFiles = [
      "components/locale-preferences.tsx",
      "components/orders/history-view.tsx",
      "components/shop/product-checkout.tsx",
      "components/shop/brand-card.tsx",
    ]

    // Match any non-type-only import statement targeting store-catalog or market-catalog
    const runtimeCatalogImport =
      /import\s+(?!type\b)[\s\S]*?\sfrom\s+["'][^"']*(?:store-catalog|market-catalog)["']/

    for (const relPath of protectedFiles) {
      const source = readFileSync(path.join(WEB_ROOT, relPath), "utf8")
      assert.doesNotMatch(
        source,
        runtimeCatalogImport,
        `${relPath} must not import runtime values from store-catalog or market-catalog`
      )
    }
  })
})
