import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, test } from "node:test"

import {
  LEGACY_NETWORK_SLUG_MAP,
  PRODUCT_MARKET_BY_SLUG,
  brandLabelForOrder,
  detectCarrierSummary,
  isSlugAvailableInCountry,
  productCurrency,
  productDisplayName,
  productMarket,
  resolveMarketRouteForOrder,
  resolveSlugFromLegacyQuery,
} from "../lib/catalog-index"
import { COUNTRY_CODES, CURRENCY_CODES } from "../lib/markets"
import {
  STORE_PRODUCTS,
  detectCarrier,
  getProductBySlug,
  productAvailableIn,
  productsForCountry,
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
    assert.equal(
      resolveSlugFromLegacyQuery("airtime", "mtn-ghana", "gh"),
      "mtn-ghana"
    )
    assert.equal(
      resolveSlugFromLegacyQuery("airtime", undefined, "ke"),
      "safaricom"
    )
    assert.equal(resolveSlugFromLegacyQuery("electricity"), "ikeja-electric")
    assert.equal(
      resolveSlugFromLegacyQuery("electricity", undefined, "gh"),
      "ecg-ghana"
    )
    assert.equal(resolveSlugFromLegacyQuery("tv"), "dstv")
    assert.equal(
      resolveSlugFromLegacyQuery("tv", "canal-plus", "fr"),
      "canal-plus"
    )
    assert.equal(resolveSlugFromLegacyQuery("esim"), "nigeria-esim")
    assert.equal(resolveSlugFromLegacyQuery("gift-card"), "amazon-gift-card")
    assert.equal(resolveSlugFromLegacyQuery(undefined, "toString"), null)
    assert.equal(resolveSlugFromLegacyQuery(), null)

    for (const country of COUNTRY_CODES) {
      const pool = productsForCountry(country)
      for (const product of pool) {
        if (!product.backendNetwork) continue
        const legacyProduct =
          product.subCategory === "telco" ? "airtime" : product.subCategory
        const expected =
          pool.find(
            (item) =>
              item.backendNetwork === product.backendNetwork &&
              item.subCategory === product.subCategory
          )?.slug ?? null
        assert.equal(
          resolveSlugFromLegacyQuery(
            legacyProduct,
            product.backendNetwork,
            country
          ),
          expected,
          `mismatch for country=${country} product=${legacyProduct} network=${product.backendNetwork}`
        )
      }
    }
  })

  test("brandLabelForOrder matches STORE_PRODUCTS lookup across all products and currencies", () => {
    for (const product of STORE_PRODUCTS) {
      if (!product.backendNetwork) continue
      const orderProduct =
        product.subCategory === "telco" ? "airtime" : product.subCategory
      const currency = productCurrency(product)
      assert.equal(
        brandLabelForOrder(orderProduct, product.backendNetwork, currency),
        STORE_PRODUCTS.find(
          (item) =>
            productCurrency(item) === currency &&
            item.backendNetwork === product.backendNetwork &&
            item.subCategory === product.subCategory
        )?.name ?? product.backendNetwork
      )
      for (const cur of CURRENCY_CODES) {
        const expected: string =
          STORE_PRODUCTS.find(
            (item) =>
              productCurrency(item) === cur &&
              item.backendNetwork === product.backendNetwork &&
              item.subCategory === product.subCategory
          )?.name ??
          STORE_PRODUCTS.find(
            (item) =>
              item.backendNetwork === product.backendNetwork &&
              item.subCategory === product.subCategory
          )?.name ??
          product.backendNetwork
        assert.equal(
          brandLabelForOrder(orderProduct, product.backendNetwork, cur),
          expected
        )
      }
    }
  })

  test("productDisplayName and resolveMarketRouteForOrder match expected catalog routes", () => {
    assert.equal(productDisplayName("airtime"), "Airtime")
    assert.equal(productDisplayName("data"), "Data")
    assert.equal(productDisplayName("esim"), "eSIM")
    assert.equal(productDisplayName("gift-card"), "Gift Card")
    assert.equal(productDisplayName("electricity"), "Electricity")
    assert.equal(productDisplayName("tv"), "Cable TV")

    assert.equal(resolveMarketRouteForOrder({}, "ng"), null)
    assert.deepEqual(
      resolveMarketRouteForOrder(
        { product: "airtime", network: "mtn-ghana", currency: "GHS" },
        "ng"
      ),
      { country: "gh", slug: "mtn-ghana" }
    )
    assert.deepEqual(
      resolveMarketRouteForOrder(
        { product: "gift-card", network: "amazon", currency: "USD" },
        "ke"
      ),
      { country: "ke", slug: "amazon-gift-card" }
    )
    assert.deepEqual(
      resolveMarketRouteForOrder(
        { product: "tv", network: "canal-plus", currency: "EUR" },
        "ng"
      ),
      { country: "fr", slug: "canal-plus" }
    )
    assert.deepEqual(
      resolveMarketRouteForOrder(
        { product: "electricity", currency: "KES" },
        "ng"
      ),
      { country: "ke", slug: "kplc-kenya" }
    )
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
      "components/orders/order-live-view.tsx",
      "components/pay/pay-link-checkout.tsx",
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
