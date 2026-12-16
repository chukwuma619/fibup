import {
  SANDBOX_NO_RESPONSE_PHONE,
  SANDBOX_PENDING_PHONE,
  SANDBOX_TIMEOUT_PHONE,
  SANDBOX_UNEXPECTED_PHONE,
  type Network,
  type Product,
} from "@workspace/providers/types"

import {
  convertMoney,
  currencyForCountry,
  defaultLiveRates,
  exactFaceFee,
  formatMoney,
  toNgn,
  type CountryCode,
  type CurrencyCode,
  type LanguageCode,
  type LiveRates,
} from "./markets"

export type StoreCategory =
  "all" | "phone-refill" | "esim" | "gift-cards" | "bills"

export type ProductSubCategory =
  "telco" | "esim" | "gift-card" | "electricity" | "tv"

export type ProductPlan = {
  code: string
  label: string
  sublabel?: string
  amountNgn: number
  tag?: string
}

export type GiftDenomination = {
  code: string
  label: string
  amountNgn: number
  usdFace?: number
}

export type StoreProduct = {
  slug: string
  name: string
  shortName: string
  category: Exclude<StoreCategory, "all">
  subCategory: ProductSubCategory
  country: string
  /** Which store shows this product. Omitted Nigeria rows stay in Nigeria; other omitted rows are global. */
  market?: CountryCode | "all"
  /** Face-value currency. Omitted rows are naira. */
  currency?: CurrencyCode
  image: string
  badge?: string
  description: string
  deliveryMethod: string
  quickAmountsNgn?: readonly number[]
  minAmountNgn?: number
  maxAmountNgn?: number
  dataPlans?: readonly ProductPlan[]
  plans?: readonly ProductPlan[]
  denominations?: readonly GiftDenomination[]
  /** Mapped backend catalog IDs when linking to Family Pay-for-Me requests */
  backendProduct?: Product
  backendNetwork?: Network
}

export type CarrierSummary = {
  slug: string
  name: string
  shortName: string
}

export const STORE_CATEGORIES: readonly {
  id: StoreCategory
  label: string
}[] = [
  { id: "all", label: "All Products" },
  { id: "phone-refill", label: "Phone Refill" },
  { id: "esim", label: "eSIMs" },
  { id: "gift-cards", label: "Gift Cards" },
  { id: "bills", label: "Bills & Utilities" },
]

export const DEFAULT_NGN_PER_CKB = 16.5

const CARRIER_SUMMARY_BY_SLUG: Readonly<Record<string, CarrierSummary>> = {
  "mtn-nigeria": {
    slug: "mtn-nigeria",
    name: "MTN Nigeria",
    shortName: "MTN",
  },
  "airtel-nigeria": {
    slug: "airtel-nigeria",
    name: "Airtel Nigeria",
    shortName: "Airtel",
  },
  "glo-nigeria": {
    slug: "glo-nigeria",
    name: "Glo Nigeria",
    shortName: "Glo",
  },
  "9mobile-nigeria": {
    slug: "9mobile-nigeria",
    name: "9mobile Nigeria",
    shortName: "9mobile",
  },
  "mtn-ghana": {
    slug: "mtn-ghana",
    name: "MTN Ghana",
    shortName: "MTN",
  },
  "telecel-ghana": {
    slug: "telecel-ghana",
    name: "Telecel Ghana",
    shortName: "Telecel",
  },
  "airteltigo-ghana": {
    slug: "airteltigo-ghana",
    name: "AirtelTigo Ghana",
    shortName: "AT",
  },
  safaricom: {
    slug: "safaricom",
    name: "Safaricom",
    shortName: "Safaricom",
  },
  "airtel-kenya": {
    slug: "airtel-kenya",
    name: "Airtel Kenya",
    shortName: "Airtel",
  },
}

export function productMarket(product: StoreProduct): CountryCode | "all" {
  if (product.market) return product.market
  if (product.country === "Nigeria") return "ng"
  return "all"
}

export function productCurrency(product: StoreProduct): CurrencyCode {
  if (product.currency) return product.currency
  const market = productMarket(product)
  if (market === "all") return "NGN"
  return currencyForCountry(market)
}

export function productAvailableIn(
  product: StoreProduct,
  country: CountryCode
): boolean {
  const market = productMarket(product)
  return market === "all" || market === country
}

export function priceRangeLabel(
  product: StoreProduct,
  lang: LanguageCode = "en",
  display?: CurrencyCode
): string {
  const native = productCurrency(product)
  const target = display ?? native
  const format = (amount: number) => {
    const converted = convertMoney(amount, native, target)
    const small = Math.abs(converted) > 0 && Math.abs(converted) < 1
    return formatMoney(
      small ? converted : Math.round(converted),
      target,
      lang,
      {
        maximumFractionDigits: small ? 2 : 0,
      }
    )
  }

  if (product.subCategory === "gift-card" && product.denominations?.length) {
    const first = product.denominations[0]!
    const last = product.denominations[product.denominations.length - 1]!
    if (!display || display === native) return `${first.label} – ${last.label}`
    return `${format(first.amountNgn)} – ${format(last.amountNgn)}`
  }

  const amounts: number[] = []
  if (product.quickAmountsNgn?.length) amounts.push(...product.quickAmountsNgn)
  if (product.dataPlans?.length) {
    amounts.push(...product.dataPlans.map((plan) => plan.amountNgn))
  }
  if (product.plans?.length) {
    amounts.push(...product.plans.map((plan) => plan.amountNgn))
  }
  if (product.minAmountNgn) amounts.push(product.minAmountNgn)
  if (product.maxAmountNgn) amounts.push(product.maxAmountNgn)
  if (amounts.length === 0) return product.country
  const min = Math.min(...amounts)
  const max = Math.max(...amounts)
  if (min === max) return format(min)
  return `${format(min)} – ${format(max)}`
}

const MTN_PREFIXES = new Set([
  "0703",
  "0704",
  "0706",
  "0803",
  "0806",
  "0810",
  "0813",
  "0814",
  "0816",
  "0903",
  "0906",
  "0913",
  "0916",
])

const AIRTEL_PREFIXES = new Set([
  "0701",
  "0708",
  "0802",
  "0808",
  "0812",
  "0901",
  "0902",
  "0904",
  "0907",
  "0911",
  "0912",
])

const GLO_PREFIXES = new Set([
  "0705",
  "0805",
  "0807",
  "0811",
  "0815",
  "0905",
  "0915",
])

const NINE_MOBILE_PREFIXES = new Set(["0809", "0817", "0818", "0908", "0909"])

const GH_PREFIXES: Record<string, string> = {
  "024": "mtn-ghana",
  "025": "mtn-ghana",
  "053": "mtn-ghana",
  "054": "mtn-ghana",
  "055": "mtn-ghana",
  "059": "mtn-ghana",
  "020": "telecel-ghana",
  "050": "telecel-ghana",
  "026": "airteltigo-ghana",
  "027": "airteltigo-ghana",
  "056": "airteltigo-ghana",
  "057": "airteltigo-ghana",
}

const KE_SAFARICOM = new Set(["010", "011", "070", "071", "072", "074", "079"])
const KE_AIRTEL = new Set(["073", "075", "078"])

const SANDBOX_LONG_PHONES = new Set<string>([
  SANDBOX_PENDING_PHONE,
  SANDBOX_TIMEOUT_PHONE,
  SANDBOX_NO_RESPONSE_PHONE,
  SANDBOX_UNEXPECTED_PHONE,
])

export function localPhoneDigits(country: CountryCode, raw: string): string {
  let digits = raw.replace(/\D/g, "")
  if (country === "gh" && digits.startsWith("233") && digits.length >= 12) {
    digits = `0${digits.slice(3)}`
  }
  if (country === "ke" && digits.startsWith("254") && digits.length >= 12) {
    digits = `0${digits.slice(3)}`
  }
  if (country === "gb" && digits.startsWith("44") && digits.length >= 12) {
    digits = `0${digits.slice(2)}`
  }
  if (country === "fr" && digits.startsWith("33") && digits.length >= 11) {
    digits = `0${digits.slice(2)}`
  }
  if (
    (country === "gh" ||
      country === "ke" ||
      country === "gb" ||
      country === "fr") &&
    digits.length === 9 &&
    !digits.startsWith("0")
  ) {
    digits = `0${digits}`
  }
  return digits.slice(0, 16)
}

export function normalizeNigerianPhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "")
  if (SANDBOX_LONG_PHONES.has(digits)) {
    return digits
  }
  if (digits.startsWith("234") && digits.length >= 13) {
    return `0${digits.slice(3, 13)}`
  }
  if (digits.length === 10 && !digits.startsWith("0")) {
    return `0${digits}`
  }
  return digits.slice(0, 11)
}

function nigerianCarrierSlug(rawPhone: string): string | null {
  const local = normalizeNigerianPhoneDigits(rawPhone)
  if (local.length < 4) return null
  const prefix = local.slice(0, 4)
  if (MTN_PREFIXES.has(prefix)) return "mtn-nigeria"
  if (AIRTEL_PREFIXES.has(prefix)) return "airtel-nigeria"
  if (GLO_PREFIXES.has(prefix)) return "glo-nigeria"
  if (NINE_MOBILE_PREFIXES.has(prefix)) return "9mobile-nigeria"
  return null
}

/** Carrier slug for a typed number. Nigeria keeps its own prefix table. */
export function carrierSlugForPhone(
  country: CountryCode,
  raw: string
): string | null {
  if (country === "ng") return null
  const digits = localPhoneDigits(country, raw)
  if (digits.length < 3) return null
  switch (country) {
    case "gh": {
      if (digits.length < 10) return null
      return GH_PREFIXES[digits.slice(0, 3)] ?? null
    }
    case "ke": {
      if (digits.length < 10) return null
      const prefix = digits.slice(0, 3)
      if (KE_SAFARICOM.has(prefix)) return "safaricom"
      if (KE_AIRTEL.has(prefix)) return "airtel-kenya"
      return null
    }
    case "gb":
    case "fr":
      return null
    default: {
      const unreachable: never = country
      return unreachable
    }
  }
}

export function detectCarrierSummary(
  country: CountryCode,
  rawPhone: string
): CarrierSummary | null {
  const slug =
    country === "ng"
      ? nigerianCarrierSlug(rawPhone)
      : carrierSlugForPhone(country, rawPhone)
  if (!slug || !Object.hasOwn(CARRIER_SUMMARY_BY_SLUG, slug)) return null
  return CARRIER_SUMMARY_BY_SLUG[slug]!
}

export function formatNigerianPhone(raw: string): string {
  const local = normalizeNigerianPhoneDigits(raw)
  if (local.length === 11) {
    return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`
  }
  return raw.trim()
}

export function formatLocalPhone(country: CountryCode, raw: string): string {
  if (country === "ng") return formatNigerianPhone(raw)
  const digits = localPhoneDigits(country, raw)
  if (digits.length >= 10) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`
  }
  return raw.trim()
}

export function dialCode(country: CountryCode): string {
  switch (country) {
    case "ng":
      return "+234"
    case "gh":
      return "+233"
    case "ke":
      return "+254"
    case "gb":
      return "+44"
    case "fr":
      return "+33"
    default: {
      const unreachable: never = country
      return unreachable
    }
  }
}

export function phonePlaceholder(country: CountryCode): string {
  switch (country) {
    case "ng":
      return "0803 123 4567"
    case "gh":
      return "024 123 4567"
    case "ke":
      return "0712 345 678"
    case "gb":
      return "07123 456789"
    case "fr":
      return "06 12 34 56 78"
    default: {
      const unreachable: never = country
      return unreachable
    }
  }
}

export function validateNigerianPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, "")
  if (SANDBOX_LONG_PHONES.has(digits)) {
    return true
  }
  if (digits.startsWith("234")) {
    return digits.length === 13
  }
  if (digits.startsWith("0")) {
    return digits.length === 11
  }
  return digits.length === 10
}

export function phoneIsValid(country: CountryCode, raw: string): boolean {
  if (country === "ng") return validateNigerianPhone(raw)
  const digits = localPhoneDigits(country, raw)
  return digits.length >= 10 && digits.length <= 16
}

const SHANNONS_PER_CKB = 100_000_000n
const RATE_SCALE = 100_000_000n
const BPS_DENOMINATOR = 10_000n
const SPREAD_BPS = 200n

function ceilingDiv(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator - 1n) / denominator
}

function formatCkbFromShannons(shannons: bigint): string {
  const whole = shannons / SHANNONS_PER_CKB
  const frac = (shannons % SHANNONS_PER_CKB).toString().padStart(8, "0")
  const trimmed = frac.slice(0, 4).replace(/0+$/, "")
  return trimmed.length > 0
    ? `${whole.toLocaleString("en-US")}.${trimmed}`
    : whole.toLocaleString("en-US")
}

export function calculateQuote(
  amount: number,
  currency: CurrencyCode,
  rates: LiveRates
) {
  const fallback = defaultLiveRates(DEFAULT_NGN_PER_CKB)
  const ngnPerCkb = rates.NGN > 0 ? rates.NGN : fallback.NGN
  const usdPerCkb = rates.USD > 0 ? rates.USD : fallback.USD
  const fiatPerCkb = rates[currency] > 0 ? rates[currency] : fallback[currency]
  const effectiveRates: LiveRates = {
    USD: usdPerCkb,
    NGN: ngnPerCkb,
    GHS: rates.GHS > 0 ? rates.GHS : fallback.GHS,
    KES: rates.KES > 0 ? rates.KES : fallback.KES,
    GBP: rates.GBP > 0 ? rates.GBP : fallback.GBP,
    EUR: rates.EUR > 0 ? rates.EUR : fallback.EUR,
  }
  const principalNgn = toNgn(amount, currency, effectiveRates)
  const feeNgn = Math.ceil(principalNgn * 0.02)
  const totalNgn = principalNgn + feeNgn
  const scaledRate = BigInt(Math.max(1, Math.round(fiatPerCkb * 1e8)))
  const amountShannons =
    currency === "NGN"
      ? ceilingDiv(
          BigInt(totalNgn) * SHANNONS_PER_CKB * RATE_SCALE,
          BigInt(Math.max(1, Math.round(ngnPerCkb * 1e8)))
        )
      : ceilingDiv(
          BigInt(Math.max(1, Math.round(amount))) *
            (BPS_DENOMINATOR + SPREAD_BPS) *
            SHANNONS_PER_CKB *
            RATE_SCALE,
          BPS_DENOMINATOR * scaledRate
        )
  const fee = currency === "NGN" ? feeNgn : exactFaceFee(amount)
  const total = Number((amount + fee).toFixed(2))
  return {
    amount,
    fee,
    total,
    currency,
    amountNgn: principalNgn,
    feeNgn,
    totalNgn,
    ngnPerCkb,
    usdPerCkb,
    fiatPerCkb,
    amountShannons: amountShannons.toString(),
    amountCkb: formatCkbFromShannons(amountShannons),
  }
}
