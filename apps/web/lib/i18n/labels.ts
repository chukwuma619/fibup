import type { CountryCode, CurrencyCode, LanguageCode } from "@/lib/markets"

import type { Dictionary } from "./en"

export function fill(
  template: string,
  vars: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = vars[key]
    return value === undefined ? "" : String(value)
  })
}

export function countryLabel(dict: Dictionary, country: CountryCode): string {
  switch (country) {
    case "ng":
      return dict.countryNG
    case "gh":
      return dict.countryGH
    case "ke":
      return dict.countryKE
    case "gb":
      return dict.countryGB
    case "fr":
      return dict.countryFR
    default: {
      const unreachable: never = country
      return unreachable
    }
  }
}

export function countryIn(
  dict: Dictionary,
  lang: LanguageCode,
  country: CountryCode
): string {
  const name = countryLabel(dict, country)
  if (lang === "fr") {
    return country === "fr" ? `en ${name}` : `au ${name}`
  }
  return name
}

export function languageLabel(dict: Dictionary, lang: LanguageCode): string {
  switch (lang) {
    case "en":
      return dict.langEn
    case "zh":
      return dict.langZh
    case "fr":
      return dict.langFr
    case "sw":
      return dict.langSw
    case "ha":
      return dict.langHa
    default: {
      const unreachable: never = lang
      return unreachable
    }
  }
}

export function currencyLabel(
  dict: Dictionary,
  currency: CurrencyCode
): string {
  switch (currency) {
    case "NGN":
      return dict.currencyNGN
    case "GHS":
      return dict.currencyGHS
    case "KES":
      return dict.currencyKES
    case "GBP":
      return dict.currencyGBP
    case "EUR":
      return dict.currencyEUR
    case "USD":
      return dict.currencyUSD
    default: {
      const unreachable: never = currency
      return unreachable
    }
  }
}
