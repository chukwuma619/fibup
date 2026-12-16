import {
  FALLBACK_UNITS_PER_USD,
  ratesFromTick,
  type LiveRates,
} from "@workspace/pricing"
import { FIAT_CURRENCIES, type FiatCurrency } from "@workspace/providers/types"

/**
 * Country, language, and display currency for the storefront.
 * Country and language are detected from the browser (Accept-Language,
 * navigator.languages, and timezone). Currency defaults to the country
 * and can be overridden.
 */

export const COUNTRY_CODES = ["ng", "gh", "ke", "gb", "fr"] as const
export type CountryCode = (typeof COUNTRY_CODES)[number]

export const LANGUAGE_CODES = ["en", "zh", "fr", "sw", "ha"] as const
export type LanguageCode = (typeof LANGUAGE_CODES)[number]

export const CURRENCY_CODES = FIAT_CURRENCIES
export type CurrencyCode = FiatCurrency

export const COUNTRY_COOKIE = "fibup-country"
export const LANGUAGE_COOKIE = "fibup-lang"
export const CURRENCY_COOKIE = "fibup-currency"
export const LOCALE_SOURCE_COOKIE = "fibup-locale-source"

export type LocaleSource = "manual" | "browser" | "accept-language"

/** Fallback local currency units per 1 USD for offline catalog range previews before a live tick loads. */
export const UNITS_PER_USD: Record<CurrencyCode, number> =
  FALLBACK_UNITS_PER_USD

export { ratesFromTick, type LiveRates }

export function defaultLiveRates(ngnPerCkb = 16.5): LiveRates {
  const usdPerCkb = ngnPerCkb / FALLBACK_UNITS_PER_USD.NGN
  return {
    USD: usdPerCkb,
    NGN: ngnPerCkb,
    GHS: usdPerCkb * FALLBACK_UNITS_PER_USD.GHS,
    KES: usdPerCkb * FALLBACK_UNITS_PER_USD.KES,
    GBP: usdPerCkb * FALLBACK_UNITS_PER_USD.GBP,
    EUR: usdPerCkb * FALLBACK_UNITS_PER_USD.EUR,
  }
}

const TIMEZONE_COUNTRY: Record<string, CountryCode> = {
  "Africa/Lagos": "ng",
  "Africa/Accra": "gh",
  "Africa/Nairobi": "ke",
  "Europe/London": "gb",
  "Europe/Paris": "fr",
}

export function isCountry(
  value: string | undefined | null
): value is CountryCode {
  return (
    value !== undefined &&
    value !== null &&
    (COUNTRY_CODES as readonly string[]).includes(value)
  )
}

export function isLanguage(
  value: string | undefined | null
): value is LanguageCode {
  return (
    value !== undefined &&
    value !== null &&
    (LANGUAGE_CODES as readonly string[]).includes(value)
  )
}

export function isCurrency(
  value: string | undefined | null
): value is CurrencyCode {
  return (
    value !== undefined &&
    value !== null &&
    (CURRENCY_CODES as readonly string[]).includes(value)
  )
}

export function currencyForCountry(country: CountryCode): CurrencyCode {
  switch (country) {
    case "ng":
      return "NGN"
    case "gh":
      return "GHS"
    case "ke":
      return "KES"
    case "gb":
      return "GBP"
    case "fr":
      return "EUR"
    default: {
      const unreachable: never = country
      return unreachable
    }
  }
}

function defaultLanguage(country: CountryCode): LanguageCode {
  switch (country) {
    case "fr":
      return "fr"
    case "ng":
    case "gh":
    case "ke":
    case "gb":
      return "en"
    default: {
      const unreachable: never = country
      return unreachable
    }
  }
}

function defaultCountryForLanguage(lang: LanguageCode): CountryCode {
  switch (lang) {
    case "fr":
      return "fr"
    case "sw":
      return "ke"
    case "ha":
      return "ng"
    case "zh":
    case "en":
      return "ng"
    default: {
      const unreachable: never = lang
      return unreachable
    }
  }
}

export function countryFlag(country: CountryCode): string {
  switch (country) {
    case "ng":
      return "🇳🇬"
    case "gh":
      return "🇬🇭"
    case "ke":
      return "🇰🇪"
    case "gb":
      return "🇬🇧"
    case "fr":
      return "🇫🇷"
    default: {
      const unreachable: never = country
      return unreachable
    }
  }
}

export function htmlLanguage(lang: LanguageCode): string {
  switch (lang) {
    case "zh":
      return "zh-CN"
    case "en":
      return "en"
    case "fr":
      return "fr"
    case "sw":
      return "sw"
    case "ha":
      return "ha"
    default: {
      const unreachable: never = lang
      return unreachable
    }
  }
}

export function intlLocale(lang: LanguageCode): string {
  switch (lang) {
    case "zh":
      return "zh-CN"
    case "fr":
      return "fr-FR"
    case "sw":
      return "sw-KE"
    case "ha":
      return "ha-NG"
    case "en":
      return "en"
    default: {
      const unreachable: never = lang
      return unreachable
    }
  }
}

type LanguageTag = { language: string; region?: string }

function parseLanguageTags(header: string | null | undefined): LanguageTag[] {
  if (!header) return []
  const tags: LanguageTag[] = []
  for (const part of header.split(",")) {
    const [rawTag] = part.trim().split(";")
    const tag = rawTag?.trim()
    if (!tag) continue
    const [language, region] = tag.split("-")
    if (!language) continue
    tags.push({
      language: language.toLowerCase(),
      region: region ? region.toUpperCase() : undefined,
    })
  }
  return tags
}

function resolveFromLanguageTags(tags: LanguageTag[]): {
  country: CountryCode
  lang: LanguageCode
} {
  let country: CountryCode | null = null
  let lang: LanguageCode | null = null
  for (const tag of tags) {
    if (!lang && isLanguage(tag.language)) lang = tag.language
    const region = tag.region?.toLowerCase()
    if (!country && isCountry(region)) country = region
  }
  if (!country && lang) country = defaultCountryForLanguage(lang)
  if (!country) country = "ng"
  if (!lang) lang = defaultLanguage(country)
  return { country, lang }
}

export function resolveServerLocale(input: {
  countryCookie?: string | null
  langCookie?: string | null
  acceptLanguage?: string | null
}): { country: CountryCode; lang: LanguageCode } {
  if (isCountry(input.countryCookie) && isLanguage(input.langCookie)) {
    return { country: input.countryCookie, lang: input.langCookie }
  }
  return resolveFromLanguageTags(parseLanguageTags(input.acceptLanguage))
}

/**
 * Prefer a timezone country when the browser also lists that region
 * (en-GB, en-NG + Africa/Lagos → Nigeria). Otherwise the first supported
 * region, then the timezone, then Nigeria.
 */
export function detectBrowserLocale(): {
  country: CountryCode
  lang: LanguageCode
} {
  const list =
    typeof navigator !== "undefined" && navigator.languages.length > 0
      ? navigator.languages
      : [typeof navigator !== "undefined" ? navigator.language : "en"]
  const tags = parseLanguageTags(list.join(","))
  const regions = tags
    .map((tag) => tag.region?.toLowerCase())
    .filter((region): region is CountryCode => isCountry(region))
  const timeZone =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : ""
  const fromZone = TIMEZONE_COUNTRY[timeZone]
  let country: CountryCode
  if (fromZone && regions.includes(fromZone)) country = fromZone
  else if (regions[0]) country = regions[0]
  else if (fromZone) country = fromZone
  else country = "ng"
  const lang =
    tags.map((tag) => tag.language).find((language) => isLanguage(language)) ??
    defaultLanguage(country)
  return { country, lang: isLanguage(lang) ? lang : defaultLanguage(country) }
}

export function localePath(
  country: CountryCode,
  lang: LanguageCode,
  path: string
): string {
  const hashIndex = path.indexOf("#")
  const hash = hashIndex >= 0 ? path.slice(hashIndex) : ""
  const withoutHash = hashIndex >= 0 ? path.slice(0, hashIndex) : path
  const queryIndex = withoutHash.indexOf("?")
  const query = queryIndex >= 0 ? withoutHash.slice(queryIndex) : ""
  const pathname =
    queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash
  const normalized = pathname.startsWith("/") ? pathname : `/${pathname}`
  const suffix = normalized === "/" ? "" : normalized
  return `/${country}/${lang}${suffix}${query}${hash}`
}

export function splitLocalePath(pathname: string): {
  country?: CountryCode
  lang?: LanguageCode
  rest: string
} {
  const segments = pathname.split("/")
  const head = segments[1] ?? ""
  const second = segments[2] ?? ""
  if (isCountry(head) && isLanguage(second)) {
    const restSegments = segments
      .slice(3)
      .filter((segment) => segment.length > 0)
    return {
      country: head,
      lang: second,
      rest: restSegments.length > 0 ? `/${restSegments.join("/")}` : "/",
    }
  }
  return { rest: pathname.length > 0 ? pathname : "/" }
}

const MAX_FORMATTER_CACHE_SIZE = 128

const numberFormatCache = new Map<string, Intl.NumberFormat>()
const dateTimeFormatCache = new Map<string, Intl.DateTimeFormat>()

export type FormatMoneyOptions = {
  minimumFractionDigits?: number
  maximumFractionDigits?: number
}

export type FormatDateTimeOptions = {
  dateStyle?: Intl.DateTimeFormatOptions["dateStyle"]
  timeStyle?: Intl.DateTimeFormatOptions["timeStyle"]
}

function getCachedNumberFormat(
  locale: string,
  currency: CurrencyCode,
  options?: FormatMoneyOptions
): Intl.NumberFormat {
  const minimumFractionDigits = options?.minimumFractionDigits
  const maximumFractionDigits =
    options?.maximumFractionDigits ??
    (minimumFractionDigits !== undefined
      ? Math.max(0, minimumFractionDigits)
      : 0)
  const key = `${locale}|${currency}|${minimumFractionDigits ?? ""}|${maximumFractionDigits}`
  const cached = numberFormatCache.get(key)
  if (cached) return cached

  const formatOptions: Intl.NumberFormatOptions = {
    style: "currency",
    currency,
    maximumFractionDigits,
  }
  if (minimumFractionDigits !== undefined) {
    formatOptions.minimumFractionDigits = minimumFractionDigits
  }
  const formatter = new Intl.NumberFormat(locale, formatOptions)
  if (numberFormatCache.size >= MAX_FORMATTER_CACHE_SIZE) {
    const oldestKey = numberFormatCache.keys().next().value
    if (oldestKey !== undefined) {
      numberFormatCache.delete(oldestKey)
    }
  }
  numberFormatCache.set(key, formatter)
  return formatter
}

function getCachedDateTimeFormat(
  locale: string,
  options?: FormatDateTimeOptions
): Intl.DateTimeFormat {
  const dateStyle = options?.dateStyle ?? "medium"
  const timeStyle = options?.timeStyle ?? "short"
  const key = `${locale}|${dateStyle}|${timeStyle}`
  const cached = dateTimeFormatCache.get(key)
  if (cached) return cached

  const formatter = new Intl.DateTimeFormat(locale, {
    dateStyle,
    timeStyle,
  })
  if (dateTimeFormatCache.size >= MAX_FORMATTER_CACHE_SIZE) {
    const oldestKey = dateTimeFormatCache.keys().next().value
    if (oldestKey !== undefined) {
      dateTimeFormatCache.delete(oldestKey)
    }
  }
  dateTimeFormatCache.set(key, formatter)
  return formatter
}

export function formatMoney(
  amount: number,
  currency: CurrencyCode,
  lang: LanguageCode,
  options?: FormatMoneyOptions
): string {
  return getCachedNumberFormat(intlLocale(lang), currency, options).format(
    amount
  )
}

export function formatDateTime(
  date: Date | string | number,
  lang: LanguageCode,
  options?: FormatDateTimeOptions
): string {
  const value = date instanceof Date ? date : new Date(date)
  return getCachedDateTimeFormat(intlLocale(lang), options).format(value)
}

export function convertMoney(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode
): number {
  if (from === to) return amount
  const usd = amount / UNITS_PER_USD[from]
  return usd * UNITS_PER_USD[to]
}

export function toNgn(
  amount: number,
  currency: CurrencyCode,
  rates: LiveRates
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0
  if (currency === "NGN") return Math.round(amount)
  const fiatRate = rates[currency]
  const ngnRate = rates.NGN
  if (!Number.isFinite(fiatRate) || fiatRate <= 0) {
    const usd = amount / UNITS_PER_USD[currency]
    return Math.max(1, Math.round(usd * UNITS_PER_USD.NGN))
  }
  return Math.max(1, Math.round(amount * (ngnRate / fiatRate)))
}

/** Fee in the face currency for DB integer storage (flat 2% spread matching lockQuote). */
export function faceFee(amount: number, currency: CurrencyCode): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0
  if (currency === "NGN") return Math.ceil(amount * 0.02)
  return Math.round(amount * 0.02)
}

/** Exact 2% fee rounded to 2 decimal places for display consistency. */
export function exactFaceFee(amount: number, spread = 0.02): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0
  return Number((amount * spread).toFixed(2))
}

export function formatMoneyPrecise(
  amount: number,
  currency: CurrencyCode,
  lang: LanguageCode
): string {
  const isWhole = Math.abs(amount - Math.round(amount)) < 1e-6
  return getCachedNumberFormat(intlLocale(lang), currency, {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(isWhole ? Math.round(amount) : amount)
}

const COOKIE_MAX_AGE = 60 * 60 * 24 * 365

export function writeLocaleCookies(
  locale: { country: CountryCode; lang: LanguageCode },
  source: LocaleSource,
  currency?: CurrencyCode
): void {
  if (typeof document === "undefined") return
  const base = `Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax`
  document.cookie = `${COUNTRY_COOKIE}=${locale.country}; ${base}`
  document.cookie = `${LANGUAGE_COOKIE}=${locale.lang}; ${base}`
  document.cookie = `${LOCALE_SOURCE_COOKIE}=${source}; ${base}`
  if (currency) {
    document.cookie = `${CURRENCY_COOKIE}=${currency}; ${base}`
  }
}

export function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null
  const prefix = `${name}=`
  for (const part of document.cookie.split(";")) {
    const trimmed = part.trim()
    if (trimmed.startsWith(prefix)) return trimmed.slice(prefix.length)
  }
  return null
}
