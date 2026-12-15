import { describe, expect, test } from "bun:test"

import {
  CURRENCY_CODES,
  LANGUAGE_CODES,
  formatDateTime,
  formatMoney,
  intlLocale,
  type FormatDateTimeOptions,
  type FormatMoneyOptions,
} from "../markets"
import { priceRangeLabel, productsForCountry } from "../store-catalog"

describe("markets cached Intl formatters", () => {
  test("formatMoney matches fresh Intl.NumberFormat across all languages, currencies, amounts, and options", () => {
    const amounts = [
      0, -0, 0.000123, 0.0042, 0.5, 0.99, -0.25, 1, -1, 100, -500, 1580.75,
      -12345.67, 999999,
    ]
    const optionCases: Array<{
      helperOptions?: FormatMoneyOptions
      intlOptions: Intl.NumberFormatOptions
    }> = [
      {
        helperOptions: undefined,
        intlOptions: { maximumFractionDigits: 0 },
      },
      {
        helperOptions: { maximumFractionDigits: 0 },
        intlOptions: { maximumFractionDigits: 0 },
      },
      {
        helperOptions: { maximumFractionDigits: 2 },
        intlOptions: { maximumFractionDigits: 2 },
      },
      {
        helperOptions: { minimumFractionDigits: 2, maximumFractionDigits: 6 },
        intlOptions: { minimumFractionDigits: 2, maximumFractionDigits: 6 },
      },
      {
        helperOptions: { minimumFractionDigits: 2 },
        intlOptions: { minimumFractionDigits: 2, maximumFractionDigits: 2 },
      },
    ]

    for (const lang of LANGUAGE_CODES) {
      const locale = intlLocale(lang)
      for (const currency of CURRENCY_CODES) {
        for (const { helperOptions, intlOptions } of optionCases) {
          const fresh = new Intl.NumberFormat(locale, {
            style: "currency",
            currency,
            ...intlOptions,
          })
          for (const amount of amounts) {
            expect(formatMoney(amount, currency, lang, helperOptions)).toBe(
              fresh.format(amount)
            )
          }
        }
      }
    }
  })

  test("formatDateTime matches fresh Intl.DateTimeFormat across all languages and date inputs", () => {
    const inputs: Array<string | Date | number> = [
      "2026-01-15T08:30:00.000Z",
      "2026-07-04T23:59:59.000Z",
      "2026-12-15T15:32:12.000Z",
      new Date("2025-11-20T00:00:00.000Z"),
      Date.UTC(2026, 5, 1, 12, 45, 0),
    ]
    const optionCases: Array<{
      helperOptions?: FormatDateTimeOptions
      intlOptions: Intl.DateTimeFormatOptions
    }> = [
      {
        helperOptions: undefined,
        intlOptions: { dateStyle: "medium", timeStyle: "short" },
      },
      {
        helperOptions: { dateStyle: "short", timeStyle: "short" },
        intlOptions: { dateStyle: "short", timeStyle: "short" },
      },
      {
        helperOptions: { dateStyle: "long", timeStyle: "medium" },
        intlOptions: { dateStyle: "long", timeStyle: "medium" },
      },
    ]

    for (const lang of LANGUAGE_CODES) {
      const locale = intlLocale(lang)
      for (const { helperOptions, intlOptions } of optionCases) {
        const fresh = new Intl.DateTimeFormat(locale, intlOptions)
        for (const input of inputs) {
          const date = input instanceof Date ? input : new Date(input)
          expect(formatDateTime(input, lang, helperOptions)).toBe(
            fresh.format(date)
          )
        }
      }
    }
  })

  test("priceRangeLabel produces valid formatted labels for Nigeria products in NGN and USD", () => {
    const ngProducts = productsForCountry("ng")
    expect(ngProducts.length).toBeGreaterThan(0)

    for (const lang of LANGUAGE_CODES) {
      for (const product of ngProducts) {
        const ngnLabel = priceRangeLabel(product, lang, "NGN")
        const usdLabel = priceRangeLabel(product, lang, "USD")
        expect(ngnLabel.length).toBeGreaterThan(0)
        expect(usdLabel.length).toBeGreaterThan(0)
      }
    }
  })

  test("reuses cached Intl.NumberFormat instances across repeated calls and bounds cache size", () => {
    const OriginalNumberFormat = Intl.NumberFormat
    let constructions = 0

    const SpyNumberFormat = function (
      this: unknown,
      locales?: Intl.LocalesArgument,
      options?: Intl.NumberFormatOptions
    ) {
      constructions += 1
      return new OriginalNumberFormat(locales, options)
    } as unknown as typeof Intl.NumberFormat
    SpyNumberFormat.supportedLocalesOf = OriginalNumberFormat.supportedLocalesOf

    Intl.NumberFormat = SpyNumberFormat
    try {
      // Use a fresh precision combination not seen by earlier tests.
      const uniqueOptions: FormatMoneyOptions = {
        minimumFractionDigits: 3,
        maximumFractionDigits: 5,
      }
      const first = formatMoney(12.3456, "USD", "en", uniqueOptions)
      const second = formatMoney(98.7654, "USD", "en", uniqueOptions)
      const third = formatMoney(0.1234, "USD", "en", uniqueOptions)

      expect(constructions).toBe(1)
      expect(first).toBe(
        new OriginalNumberFormat("en", {
          style: "currency",
          currency: "USD",
          minimumFractionDigits: 3,
          maximumFractionDigits: 5,
        }).format(12.3456)
      )
      expect(second).not.toBe(first)
      expect(third).not.toBe(first)

      // Fill beyond the 128-entry cap using distinct valid fraction-digit combinations
      // across languages and currencies to confirm oldest entries are evicted.
      const baselineConstructions = constructions
      const keys: Array<{
        currency: (typeof CURRENCY_CODES)[number]
        lang: (typeof LANGUAGE_CODES)[number]
        options: FormatMoneyOptions
      }> = []

      for (const lang of LANGUAGE_CODES) {
        for (const currency of CURRENCY_CODES) {
          for (let max = 4; max <= 8; max += 1) {
            keys.push({
              currency,
              lang,
              options: { minimumFractionDigits: 1, maximumFractionDigits: max },
            })
          }
        }
      }
      // 5 * 6 * 5 = 150 distinct keys (> 128)
      expect(keys.length).toBeGreaterThan(128)
      for (const entry of keys) {
        formatMoney(42.5, entry.currency, entry.lang, entry.options)
      }
      const afterFill = constructions
      expect(afterFill - baselineConstructions).toBe(keys.length)

      // The most recently inserted key must still be cached (0 new constructions).
      const newest = keys[keys.length - 1]!
      formatMoney(99.9, newest.currency, newest.lang, newest.options)
      expect(constructions).toBe(afterFill)

      // The first key (which was inserted > 128 entries ago) must have been evicted.
      const oldest = keys[0]!
      formatMoney(99.9, oldest.currency, oldest.lang, oldest.options)
      expect(constructions).toBe(afterFill + 1)
    } finally {
      Intl.NumberFormat = OriginalNumberFormat
    }
  })

  test("reuses cached Intl.DateTimeFormat instances across repeated calls", () => {
    const OriginalDateTimeFormat = Intl.DateTimeFormat
    let constructions = 0

    const SpyDateTimeFormat = function (
      this: unknown,
      locales?: Intl.LocalesArgument,
      options?: Intl.DateTimeFormatOptions
    ) {
      constructions += 1
      return new OriginalDateTimeFormat(locales, options)
    } as unknown as typeof Intl.DateTimeFormat
    SpyDateTimeFormat.supportedLocalesOf =
      OriginalDateTimeFormat.supportedLocalesOf

    Intl.DateTimeFormat = SpyDateTimeFormat
    try {
      // Use a fresh style combination not seen by earlier tests.
      const uniqueOptions: FormatDateTimeOptions = {
        dateStyle: "full",
        timeStyle: "short",
      }
      const first = formatDateTime(
        "2026-03-10T10:15:00.000Z",
        "en",
        uniqueOptions
      )
      const second = formatDateTime(
        "2026-08-22T18:45:00.000Z",
        "en",
        uniqueOptions
      )

      expect(constructions).toBe(1)
      expect(first).toBe(
        new OriginalDateTimeFormat("en", uniqueOptions).format(
          new Date("2026-03-10T10:15:00.000Z")
        )
      )
      expect(second).not.toBe(first)
    } finally {
      Intl.DateTimeFormat = OriginalDateTimeFormat
    }
  })
})
