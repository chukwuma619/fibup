import type { Network, Product } from "@workspace/providers/types"

import type { ProductSubCategory } from "./catalog-helpers"
import type { CountryCode, CurrencyCode } from "./markets"

export const LEGACY_NETWORK_SLUG_MAP: Readonly<Record<string, string>> = {
  mtn: "mtn-nigeria",
  airtel: "airtel-nigeria",
  glo: "glo-nigeria",
  etisalat: "9mobile-nigeria",
  "nigeria-esim": "nigeria-esim",
  "africa-esim": "africa-esim",
  "global-esim": "global-esim",
  "europe-esim": "uk-europe-esim",
  apple: "apple-gift-card",
  amazon: "amazon-gift-card",
  steam: "steam-gift-card",
  playstation: "playstation-gift-card",
  netflix: "netflix-gift-card",
  spotify: "spotify-gift-card",
  "google-play": "google-play-gift-card",
  uber: "uber-gift-card",
  jumia: "jumia-nigeria",
  shoprite: "shoprite-nigeria",
  "ikeja-electric": "ikeja-electric",
  "eko-electric": "eko-electric",
  "abuja-electric": "abuja-electric",
  dstv: "dstv",
  gotv: "gotv",
  startimes: "startimes",
  showmax: "showmax",
  "mtn-ghana": "mtn-ghana",
  "telecel-ghana": "telecel-ghana",
  "airteltigo-ghana": "airteltigo-ghana",
  "ecg-ghana": "ecg-ghana",
  "dstv-ghana": "dstv-ghana",
  safaricom: "safaricom",
  "airtel-kenya": "airtel-kenya",
  "kplc-kenya": "kplc-kenya",
  "dstv-kenya": "dstv-kenya",
  "gotv-kenya": "gotv-kenya",
  "ee-uk": "ee-uk",
  "o2-uk": "o2-uk",
  "vodafone-uk": "vodafone-uk",
  "three-uk": "three-uk",
  "sky-uk": "sky-uk",
  "orange-france": "orange-france",
  "sfr-france": "sfr-france",
  "bouygues-france": "bouygues-france",
  "free-france": "free-france",
  "canal-plus": "canal-plus",
}

type CatalogLegacyEntry = readonly [
  slug: string,
  name: string,
  market: CountryCode | "all",
  currency: CurrencyCode,
  subCategory: ProductSubCategory,
  backendNetwork: Network,
]

const CATALOG_LEGACY_ENTRIES: readonly CatalogLegacyEntry[] = [
  ["mtn-nigeria", "MTN Nigeria", "ng", "NGN", "telco", "mtn"],
  ["airtel-nigeria", "Airtel Nigeria", "ng", "NGN", "telco", "airtel"],
  ["glo-nigeria", "Glo Nigeria", "ng", "NGN", "telco", "glo"],
  ["9mobile-nigeria", "9mobile Nigeria", "ng", "NGN", "telco", "etisalat"],
  ["nigeria-esim", "Nigeria 5G eSIM", "ng", "NGN", "esim", "nigeria-esim"],
  ["africa-esim", "Africa Regional eSIM", "all", "USD", "esim", "africa-esim"],
  ["global-esim", "Global Travel eSIM", "all", "USD", "esim", "global-esim"],
  [
    "uk-europe-esim",
    "UK & Europe 5G eSIM",
    "all",
    "USD",
    "esim",
    "europe-esim",
  ],
  ["apple-gift-card", "Apple Gift Card", "all", "USD", "gift-card", "apple"],
  [
    "amazon-gift-card",
    "Amazon.com Gift Card",
    "all",
    "USD",
    "gift-card",
    "amazon",
  ],
  ["steam-gift-card", "Steam Wallet Code", "all", "USD", "gift-card", "steam"],
  [
    "playstation-gift-card",
    "PlayStation Store",
    "all",
    "USD",
    "gift-card",
    "playstation",
  ],
  [
    "netflix-gift-card",
    "Netflix Gift Card",
    "all",
    "USD",
    "gift-card",
    "netflix",
  ],
  [
    "spotify-gift-card",
    "Spotify Premium",
    "all",
    "USD",
    "gift-card",
    "spotify",
  ],
  [
    "google-play-gift-card",
    "Google Play",
    "all",
    "USD",
    "gift-card",
    "google-play",
  ],
  ["uber-gift-card", "Uber & Uber Eats", "all", "USD", "gift-card", "uber"],
  ["jumia-nigeria", "Jumia Nigeria", "ng", "NGN", "gift-card", "jumia"],
  [
    "shoprite-nigeria",
    "Shoprite Nigeria",
    "ng",
    "NGN",
    "gift-card",
    "shoprite",
  ],
  [
    "ikeja-electric",
    "Ikeja Electric (IKEDC)",
    "ng",
    "NGN",
    "electricity",
    "ikeja-electric",
  ],
  [
    "eko-electric",
    "Eko Electric (EKEDC)",
    "ng",
    "NGN",
    "electricity",
    "eko-electric",
  ],
  [
    "abuja-electric",
    "Abuja Electric (AEDC)",
    "ng",
    "NGN",
    "electricity",
    "abuja-electric",
  ],
  ["dstv", "DStv Nigeria", "ng", "NGN", "tv", "dstv"],
  ["gotv", "GOtv Nigeria", "ng", "NGN", "tv", "gotv"],
  ["startimes", "StarTimes Nigeria", "ng", "NGN", "tv", "startimes"],
  ["showmax", "Showmax Nigeria", "ng", "NGN", "tv", "showmax"],
  ["mtn-ghana", "MTN Ghana", "gh", "GHS", "telco", "mtn-ghana"],
  ["telecel-ghana", "Telecel Ghana", "gh", "GHS", "telco", "telecel-ghana"],
  [
    "airteltigo-ghana",
    "AirtelTigo Ghana",
    "gh",
    "GHS",
    "telco",
    "airteltigo-ghana",
  ],
  ["ecg-ghana", "ECG Ghana", "gh", "GHS", "electricity", "ecg-ghana"],
  ["dstv-ghana", "DStv Ghana", "gh", "GHS", "tv", "dstv-ghana"],
  ["safaricom", "Safaricom", "ke", "KES", "telco", "safaricom"],
  ["airtel-kenya", "Airtel Kenya", "ke", "KES", "telco", "airtel-kenya"],
  [
    "kplc-kenya",
    "Kenya Power (KPLC)",
    "ke",
    "KES",
    "electricity",
    "kplc-kenya",
  ],
  ["dstv-kenya", "DStv Kenya", "ke", "KES", "tv", "dstv-kenya"],
  ["gotv-kenya", "GOtv Kenya", "ke", "KES", "tv", "gotv-kenya"],
  ["ee-uk", "EE", "gb", "GBP", "telco", "ee-uk"],
  ["o2-uk", "O2", "gb", "GBP", "telco", "o2-uk"],
  ["vodafone-uk", "Vodafone UK", "gb", "GBP", "telco", "vodafone-uk"],
  ["three-uk", "Three", "gb", "GBP", "telco", "three-uk"],
  ["sky-uk", "Sky TV", "gb", "GBP", "tv", "sky-uk"],
  ["orange-france", "Orange France", "fr", "EUR", "telco", "orange-france"],
  ["sfr-france", "SFR", "fr", "EUR", "telco", "sfr-france"],
  [
    "bouygues-france",
    "Bouygues Telecom",
    "fr",
    "EUR",
    "telco",
    "bouygues-france",
  ],
  ["free-france", "Free Mobile", "fr", "EUR", "telco", "free-france"],
  ["canal-plus", "Canal+", "fr", "EUR", "tv", "canal-plus"],
]

export function resolveSlugFromLegacyQuery(
  product?: string,
  network?: string,
  country?: CountryCode
): string | null {
  if (!product && !network) return null
  const pool = country
    ? CATALOG_LEGACY_ENTRIES.filter(
        (entry) => entry[2] === "all" || entry[2] === country
      )
    : CATALOG_LEGACY_ENTRIES
  const matchesProduct = (entry: CatalogLegacyEntry) => {
    if (!product) return true
    if (product === "airtime" || product === "data") {
      return entry[4] === "telco"
    }
    return entry[4] === product
  }
  if (network) {
    const scoped = pool.find(
      (entry) => entry[5] === network && matchesProduct(entry)
    )
    if (scoped) return scoped[0]
    const fallback = CATALOG_LEGACY_ENTRIES.find(
      (entry) => entry[5] === network && matchesProduct(entry)
    )
    if (fallback) return fallback[0]
  }
  switch (product) {
    case "airtime":
    case "data":
      return pool.find((entry) => entry[4] === "telco")?.[0] ?? "mtn-nigeria"
    case "electricity":
      return (
        pool.find((entry) => entry[4] === "electricity")?.[0] ??
        "ikeja-electric"
      )
    case "tv":
      return pool.find((entry) => entry[4] === "tv")?.[0] ?? "dstv"
    case "esim":
      return pool.find((entry) => entry[4] === "esim")?.[0] ?? "nigeria-esim"
    case "gift-card":
      return "amazon-gift-card"
    default:
      return null
  }
}

export function productDisplayName(product: Product): string {
  switch (product) {
    case "airtime":
      return "Airtime"
    case "data":
      return "Data"
    case "esim":
      return "eSIM"
    case "gift-card":
      return "Gift Card"
    case "electricity":
      return "Electricity"
    case "tv":
      return "Cable TV"
    default: {
      const unreachable: never = product
      return String(unreachable)
    }
  }
}

const CURRENCY_PREFERRED_COUNTRY: Partial<Record<string, CountryCode>> = {
  NGN: "ng",
  GHS: "gh",
  KES: "ke",
  GBP: "gb",
  EUR: "fr",
}

export function resolveMarketRouteForOrder(
  input: { product?: string; network?: string; currency?: string },
  fallbackCountry: CountryCode
): { country: CountryCode; slug: string } | null {
  const { product, network, currency } = input
  if (!product && !network) return null
  const preferredCountry =
    (currency ? CURRENCY_PREFERRED_COUNTRY[currency] : undefined) ??
    fallbackCountry

  const matchesProduct = (entry: CatalogLegacyEntry) => {
    if (!product) return true
    if (product === "airtime" || product === "data") {
      return entry[4] === "telco"
    }
    return entry[4] === product
  }

  const entryAvailableIn = (
    entry: CatalogLegacyEntry,
    country: CountryCode
  ): boolean => entry[2] === "all" || entry[2] === country

  const routeForEntry = (
    entry: CatalogLegacyEntry
  ): { country: CountryCode; slug: string } => ({
    country: entry[2] === "all" ? fallbackCountry : entry[2],
    slug: entry[0],
  })

  if (network) {
    const candidates = CATALOG_LEGACY_ENTRIES.filter(
      (entry) => entry[5] === network && matchesProduct(entry)
    )
    const exactMatch =
      (currency
        ? (candidates.find(
            (entry) =>
              entry[3] === currency && entryAvailableIn(entry, preferredCountry)
          ) ?? candidates.find((entry) => entry[3] === currency))
        : undefined) ??
      candidates.find((entry) => entryAvailableIn(entry, preferredCountry)) ??
      candidates[0]
    if (exactMatch) {
      return routeForEntry(exactMatch)
    }
  }

  const fallbackSlug = resolveSlugFromLegacyQuery(
    product,
    network,
    preferredCountry
  )
  if (!fallbackSlug) return null
  const matched = CATALOG_LEGACY_ENTRIES.find(
    (entry) => entry[0] === fallbackSlug
  )
  if (matched) return routeForEntry(matched)
  return { country: preferredCountry, slug: fallbackSlug }
}

export function brandLabelForOrder(
  product: Product,
  network: Network,
  currency?: string
): string {
  const expectedSub =
    product === "airtime" || product === "data" ? "telco" : product
  if (currency) {
    const match = CATALOG_LEGACY_ENTRIES.find(
      (entry) =>
        entry[3] === currency &&
        entry[5] === network &&
        entry[4] === expectedSub
    )
    if (match) return match[1]
  }
  const fallback = CATALOG_LEGACY_ENTRIES.find(
    (entry) => entry[5] === network && entry[4] === expectedSub
  )
  return fallback?.[1] ?? network
}
