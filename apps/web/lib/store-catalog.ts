import {
  ELECTRICITY_VARIATIONS,
  variationsForSelection,
  type VariationOption,
} from "@workspace/providers/catalog"
import {
  SANDBOX_NO_RESPONSE_PHONE,
  SANDBOX_PENDING_PHONE,
  SANDBOX_TIMEOUT_PHONE,
  SANDBOX_UNEXPECTED_PHONE,
  type Network,
  type Product,
} from "@workspace/providers/types"

import {
  EXTRA_STORE_PRODUCTS,
  carrierSlugForPhone,
  localPhoneDigits,
} from "./market-catalog"
import {
  UNITS_PER_USD,
  convertMoney,
  currencyForCountry,
  faceFee,
  intlLocale,
  toNgn,
  type CountryCode,
  type CurrencyCode,
  type LanguageCode,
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

function toProductPlans(
  variations: readonly VariationOption[],
  defaultAmountNgn = 0
): readonly ProductPlan[] {
  return variations.map((variation) => ({
    code: variation.code,
    label: variation.label,
    ...(variation.sublabel !== undefined
      ? { sublabel: variation.sublabel }
      : {}),
    amountNgn: variation.amountNgn ?? defaultAmountNgn,
    ...(variation.tag !== undefined ? { tag: variation.tag } : {}),
  }))
}

function toGiftDenominations(
  variations: readonly VariationOption[]
): readonly GiftDenomination[] {
  return variations.map((variation) => ({
    code: variation.code,
    label: variation.label,
    amountNgn: variation.amountNgn ?? 0,
    ...(variation.usdFace !== undefined ? { usdFace: variation.usdFace } : {}),
  }))
}

const ELECTRICITY_AMOUNTS = [2000, 5000, 10000, 20000, 50000] as const
const ELECTRICITY_PLANS: readonly ProductPlan[] = toProductPlans(
  ELECTRICITY_VARIATIONS,
  5000
)

const CORE_STORE_PRODUCTS: StoreProduct[] = [
  // Phone Refill (Nigeria Carriers)
  {
    slug: "mtn-nigeria",
    name: "MTN Nigeria",
    shortName: "MTN",
    category: "phone-refill",
    subCategory: "telco",
    country: "Nigeria",
    image: "/brands/mtn.svg",
    badge: "Popular",
    description:
      "Send instant MTN airtime or mobile data bundles to any MTN Nigeria line.",
    deliveryMethod: "Direct carrier top-up",
    quickAmountsNgn: [500, 1000, 2000, 5000, 10000],
    minAmountNgn: 100,
    maxAmountNgn: 50000,
    dataPlans: toProductPlans(variationsForSelection("data", "mtn")),
    backendProduct: "airtime",
    backendNetwork: "mtn",
  },
  {
    slug: "airtel-nigeria",
    name: "Airtel Nigeria",
    shortName: "Airtel",
    category: "phone-refill",
    subCategory: "telco",
    country: "Nigeria",
    image: "/brands/airtel.svg",
    badge: "Popular",
    description:
      "Instant Airtel Nigeria airtime and 4G/5G data bundles delivered in seconds.",
    deliveryMethod: "Direct carrier top-up",
    quickAmountsNgn: [500, 1000, 2000, 5000, 10000],
    minAmountNgn: 100,
    maxAmountNgn: 50000,
    dataPlans: toProductPlans(variationsForSelection("data", "airtel")),
    backendProduct: "airtime",
    backendNetwork: "airtel",
  },
  {
    slug: "glo-nigeria",
    name: "Glo Nigeria",
    shortName: "Glo",
    category: "phone-refill",
    subCategory: "telco",
    country: "Nigeria",
    image: "/brands/glo.svg",
    description:
      "Recharge any Glo Mobile line with instant airtime or high-value data plans.",
    deliveryMethod: "Direct carrier top-up",
    quickAmountsNgn: [500, 1000, 2000, 5000, 10000],
    minAmountNgn: 100,
    maxAmountNgn: 50000,
    dataPlans: toProductPlans(variationsForSelection("data", "glo")),
    backendProduct: "airtime",
    backendNetwork: "glo",
  },
  {
    slug: "9mobile-nigeria",
    name: "9mobile Nigeria",
    shortName: "9mobile",
    category: "phone-refill",
    subCategory: "telco",
    country: "Nigeria",
    image: "/brands/9mobile.svg",
    description:
      "Top up 9mobile Nigeria airtime and data bundles directly to any phone number.",
    deliveryMethod: "Direct carrier top-up",
    quickAmountsNgn: [500, 1000, 2000, 5000, 10000],
    minAmountNgn: 100,
    maxAmountNgn: 50000,
    dataPlans: toProductPlans(variationsForSelection("data", "etisalat")),
    backendProduct: "airtime",
    backendNetwork: "etisalat",
  },

  // eSIMs
  {
    slug: "nigeria-esim",
    name: "Nigeria 5G eSIM",
    shortName: "Nigeria eSIM",
    category: "esim",
    subCategory: "esim",
    country: "Nigeria",
    image: "/brands/esim-nigeria.svg",
    badge: "5G",
    description:
      "High-speed local 5G/LTE data eSIM for Lagos, Abuja, and nationwide Nigeria. Scan the QR code to activate in seconds.",
    deliveryMethod: "Instant eSIM QR & activation code",
    backendProduct: "esim",
    backendNetwork: "nigeria-esim",
    plans: toProductPlans(variationsForSelection("esim", "nigeria-esim")),
  },
  {
    slug: "africa-esim",
    name: "Africa Regional eSIM",
    shortName: "Africa eSIM",
    category: "esim",
    subCategory: "esim",
    country: "25+ Countries",
    image: "/brands/esim-africa.svg",
    description:
      "Seamless roaming across Nigeria, Ghana, Kenya, South Africa, Egypt, Morocco, and 20+ African destinations.",
    deliveryMethod: "Instant eSIM QR & activation code",
    backendProduct: "esim",
    backendNetwork: "africa-esim",
    plans: toProductPlans(variationsForSelection("esim", "africa-esim")),
  },
  {
    slug: "global-esim",
    name: "Global Travel eSIM",
    shortName: "Global eSIM",
    category: "esim",
    subCategory: "esim",
    country: "140+ Countries",
    image: "/brands/esim-global.svg",
    badge: "140+ Countries",
    description:
      "One travel eSIM for 140+ countries worldwide. Stay connected the moment you land with zero roaming surprises.",
    deliveryMethod: "Instant eSIM QR & activation code",
    backendProduct: "esim",
    backendNetwork: "global-esim",
    plans: toProductPlans(variationsForSelection("esim", "global-esim")),
  },
  {
    slug: "uk-europe-esim",
    name: "UK & Europe 5G eSIM",
    shortName: "UK & Europe",
    category: "esim",
    subCategory: "esim",
    country: "38 Countries",
    image: "/brands/esim-europe.svg",
    description:
      "High-speed 5G coverage across the United Kingdom and 37 European destinations with instant QR setup.",
    deliveryMethod: "Instant eSIM QR & activation code",
    backendProduct: "esim",
    backendNetwork: "europe-esim",
    plans: toProductPlans(variationsForSelection("esim", "europe-esim")),
  },

  // Gift Cards
  {
    slug: "apple-gift-card",
    name: "Apple Gift Card",
    shortName: "Apple",
    category: "gift-cards",
    subCategory: "gift-card",
    country: "United States · USD",
    image: "/brands/apple.svg",
    badge: "Popular",
    description:
      "Redeem on the App Store, Apple Music, iCloud+, Apple TV+, games, and apps.",
    deliveryMethod: "Instant digital voucher code",
    denominations: toGiftDenominations(
      variationsForSelection("gift-card", "apple")
    ),
    backendProduct: "gift-card",
    backendNetwork: "apple",
  },
  {
    slug: "amazon-gift-card",
    name: "Amazon.com Gift Card",
    shortName: "Amazon",
    category: "gift-cards",
    subCategory: "gift-card",
    country: "United States · USD",
    image: "/brands/amazon.svg",
    description:
      "Shop millions of products on Amazon.com with instant digital claim code delivery.",
    deliveryMethod: "Instant digital voucher code",
    denominations: toGiftDenominations(
      variationsForSelection("gift-card", "amazon")
    ),
    backendProduct: "gift-card",
    backendNetwork: "amazon",
  },
  {
    slug: "steam-gift-card",
    name: "Steam Wallet Code",
    shortName: "Steam",
    category: "gift-cards",
    subCategory: "gift-card",
    country: "Global · USD",
    image: "/brands/steam.svg",
    badge: "Popular",
    description:
      "Add funds directly to your Steam Wallet for PC games, DLC, and in-game items.",
    deliveryMethod: "Instant digital voucher code",
    denominations: toGiftDenominations(
      variationsForSelection("gift-card", "steam")
    ),
    backendProduct: "gift-card",
    backendNetwork: "steam",
  },
  {
    slug: "playstation-gift-card",
    name: "PlayStation Store",
    shortName: "PlayStation",
    category: "gift-cards",
    subCategory: "gift-card",
    country: "United States · USD",
    image: "/brands/playstation.svg",
    description:
      "Top up your PlayStation Network wallet for PS5/PS4 games, add-ons, and PS Plus.",
    deliveryMethod: "Instant digital voucher code",
    denominations: toGiftDenominations(
      variationsForSelection("gift-card", "playstation")
    ),
    backendProduct: "gift-card",
    backendNetwork: "playstation",
  },
  {
    slug: "netflix-gift-card",
    name: "Netflix Gift Card",
    shortName: "Netflix",
    category: "gift-cards",
    subCategory: "gift-card",
    country: "Global · USD",
    image: "/brands/netflix.svg",
    description:
      "Pay for your Netflix subscription or send a digital streaming gift code to friends.",
    deliveryMethod: "Instant digital voucher code",
    denominations: toGiftDenominations(
      variationsForSelection("gift-card", "netflix")
    ),
    backendProduct: "gift-card",
    backendNetwork: "netflix",
  },
  {
    slug: "spotify-gift-card",
    name: "Spotify Premium",
    shortName: "Spotify",
    category: "gift-cards",
    subCategory: "gift-card",
    country: "United States · USD",
    image: "/brands/spotify.svg",
    description:
      "Enjoy ad-free music and podcasts on Spotify Premium with an instant gift PIN.",
    deliveryMethod: "Instant digital voucher code",
    denominations: toGiftDenominations(
      variationsForSelection("gift-card", "spotify")
    ),
    backendProduct: "gift-card",
    backendNetwork: "spotify",
  },
  {
    slug: "google-play-gift-card",
    name: "Google Play",
    shortName: "Google Play",
    category: "gift-cards",
    subCategory: "gift-card",
    country: "United States · USD",
    image: "/brands/google-play.svg",
    description:
      "Apps, games, movies, and Google One storage with instant digital code delivery.",
    deliveryMethod: "Instant digital voucher code",
    denominations: toGiftDenominations(
      variationsForSelection("gift-card", "google-play")
    ),
    backendProduct: "gift-card",
    backendNetwork: "google-play",
  },
  {
    slug: "uber-gift-card",
    name: "Uber & Uber Eats",
    shortName: "Uber",
    category: "gift-cards",
    subCategory: "gift-card",
    country: "United States · USD",
    image: "/brands/uber.svg",
    description:
      "Redeem for Uber rides and Uber Eats orders in supported cities worldwide.",
    deliveryMethod: "Instant digital voucher code",
    denominations: toGiftDenominations(
      variationsForSelection("gift-card", "uber")
    ),
    backendProduct: "gift-card",
    backendNetwork: "uber",
  },
  {
    slug: "jumia-nigeria",
    name: "Jumia Nigeria",
    shortName: "Jumia",
    category: "gift-cards",
    subCategory: "gift-card",
    country: "Nigeria",
    image: "/brands/jumia.svg",
    badge: "Nigeria",
    description:
      "Shop electronics, fashion, groceries, and home essentials on Jumia.com.ng.",
    deliveryMethod: "Instant digital voucher code",
    denominations: toGiftDenominations(
      variationsForSelection("gift-card", "jumia")
    ),
    backendProduct: "gift-card",
    backendNetwork: "jumia",
  },
  {
    slug: "shoprite-nigeria",
    name: "Shoprite Nigeria",
    shortName: "Shoprite",
    category: "gift-cards",
    subCategory: "gift-card",
    country: "Nigeria",
    image: "/brands/shoprite.svg",
    badge: "Nigeria",
    description:
      "Digital shopping voucher redeemable at Shoprite stores across Nigeria.",
    deliveryMethod: "Instant digital voucher code",
    denominations: toGiftDenominations(
      variationsForSelection("gift-card", "shoprite")
    ),
    backendProduct: "gift-card",
    backendNetwork: "shoprite",
  },

  // Bills & Utilities (Nigeria)
  {
    slug: "ikeja-electric",
    name: "Ikeja Electric (IKEDC)",
    shortName: "Ikeja Electric",
    category: "bills",
    subCategory: "electricity",
    country: "Nigeria",
    image: "/brands/ikeja-electric.svg",
    badge: "Popular",
    description:
      "Pay IKEDC prepaid or postpaid electricity meters and receive your 20-digit token immediately.",
    deliveryMethod: "Instant 20-digit meter token",
    quickAmountsNgn: ELECTRICITY_AMOUNTS,
    minAmountNgn: 500,
    maxAmountNgn: 500000,
    plans: ELECTRICITY_PLANS,
    backendProduct: "electricity",
    backendNetwork: "ikeja-electric",
  },
  {
    slug: "eko-electric",
    name: "Eko Electric (EKEDC)",
    shortName: "Eko Electric",
    category: "bills",
    subCategory: "electricity",
    country: "Nigeria",
    image: "/brands/eko-electric.svg",
    description:
      "Instant EKEDC prepaid meter tokens and postpaid electricity bill settlement.",
    deliveryMethod: "Instant 20-digit meter token",
    quickAmountsNgn: ELECTRICITY_AMOUNTS,
    minAmountNgn: 500,
    maxAmountNgn: 500000,
    plans: ELECTRICITY_PLANS,
    backendProduct: "electricity",
    backendNetwork: "eko-electric",
  },
  {
    slug: "abuja-electric",
    name: "Abuja Electric (AEDC)",
    shortName: "Abuja Electric",
    category: "bills",
    subCategory: "electricity",
    country: "Nigeria",
    image: "/brands/abuja-electric.svg",
    description:
      "Buy AEDC prepaid meter tokens or settle postpaid bills across FCT Abuja and environs.",
    deliveryMethod: "Instant 20-digit meter token",
    quickAmountsNgn: ELECTRICITY_AMOUNTS,
    minAmountNgn: 500,
    maxAmountNgn: 500000,
    plans: ELECTRICITY_PLANS,
    backendProduct: "electricity",
    backendNetwork: "abuja-electric",
  },
  {
    slug: "dstv",
    name: "DStv Nigeria",
    shortName: "DStv",
    category: "bills",
    subCategory: "tv",
    country: "Nigeria",
    image: "/brands/dstv.svg",
    badge: "Popular",
    description:
      "Renew your DStv bouquet in seconds by entering your smartcard / IUC number.",
    deliveryMethod: "Direct smartcard activation",
    plans: toProductPlans(variationsForSelection("tv", "dstv")),
    backendProduct: "tv",
    backendNetwork: "dstv",
  },
  {
    slug: "gotv",
    name: "GOtv Nigeria",
    shortName: "GOtv",
    category: "bills",
    subCategory: "tv",
    country: "Nigeria",
    image: "/brands/gotv.svg",
    description:
      "Instant GOtv subscription renewal for any active IUC decoder number.",
    deliveryMethod: "Direct smartcard activation",
    plans: toProductPlans(variationsForSelection("tv", "gotv")),
    backendProduct: "tv",
    backendNetwork: "gotv",
  },
  {
    slug: "startimes",
    name: "StarTimes Nigeria",
    shortName: "StarTimes",
    category: "bills",
    subCategory: "tv",
    country: "Nigeria",
    image: "/brands/startimes.svg",
    description:
      "Top up your StarTimes smartcard with Nova, Basic, or Smart bouquets.",
    deliveryMethod: "Direct smartcard activation",
    plans: toProductPlans(variationsForSelection("tv", "startimes")),
    backendProduct: "tv",
    backendNetwork: "startimes",
  },
  {
    slug: "showmax",
    name: "Showmax Nigeria",
    shortName: "Showmax",
    category: "bills",
    subCategory: "tv",
    country: "Nigeria",
    image: "/brands/showmax.svg",
    description:
      "Activate Showmax Entertainment or Premier League Mobile passes immediately.",
    deliveryMethod: "Instant subscription pass",
    plans: toProductPlans(variationsForSelection("tv", "showmax")),
    backendProduct: "tv",
    backendNetwork: "showmax",
  },
]

export const STORE_PRODUCTS: readonly StoreProduct[] = [
  ...CORE_STORE_PRODUCTS,
  ...EXTRA_STORE_PRODUCTS,
]

export const POPULAR_BY_COUNTRY: Record<CountryCode, readonly string[]> = {
  ng: ["mtn-nigeria", "airtel-nigeria", "glo-nigeria", "dstv"],
  gh: ["mtn-ghana", "telecel-ghana", "airteltigo-ghana", "ecg-ghana"],
  ke: ["safaricom", "airtel-kenya", "kplc-kenya", "dstv-kenya"],
  gb: ["ee-uk", "o2-uk", "vodafone-uk", "sky-uk"],
  fr: ["orange-france", "sfr-france", "bouygues-france", "canal-plus"],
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

export function productsForCountry(country: CountryCode): StoreProduct[] {
  return STORE_PRODUCTS.filter((product) =>
    productAvailableIn(product, country)
  )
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
    return new Intl.NumberFormat(intlLocale(lang), {
      style: "currency",
      currency: target,
      maximumFractionDigits: small ? 2 : 0,
    }).format(small ? converted : Math.round(converted))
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

export function getProductBySlug(slug: string): StoreProduct | undefined {
  return STORE_PRODUCTS.find((item) => item.slug === slug)
}

export function resolveSlugFromLegacyQuery(
  product?: string,
  network?: string
): string | null {
  if (!product && !network) return null
  if (network) {
    const byNetwork = STORE_PRODUCTS.find(
      (item) => item.backendNetwork === network
    )
    if (byNetwork) return byNetwork.slug
  }
  switch (product) {
    case "airtime":
    case "data":
      return "mtn-nigeria"
    case "electricity":
      return "ikeja-electric"
    case "tv":
      return "dstv"
    case "esim":
      return "esim-nigeria"
    case "gift-card":
      return "amazon"
    default:
      return null
  }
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

const SANDBOX_LONG_PHONES = new Set<string>([
  SANDBOX_PENDING_PHONE,
  SANDBOX_TIMEOUT_PHONE,
  SANDBOX_NO_RESPONSE_PHONE,
  SANDBOX_UNEXPECTED_PHONE,
])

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

export function detectCarrier(
  country: CountryCode,
  rawPhone: string
): StoreProduct | null {
  if (country === "ng") return detectNigerianCarrier(rawPhone)
  const slug = carrierSlugForPhone(country, rawPhone)
  if (!slug) return null
  return getProductBySlug(slug) ?? null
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

export function phoneIsValid(country: CountryCode, raw: string): boolean {
  if (country === "ng") return validateNigerianPhone(raw)
  const digits = localPhoneDigits(country, raw)
  return digits.length >= 10 && digits.length <= 16
}

export function detectNigerianCarrier(rawPhone: string): StoreProduct | null {
  const local = normalizeNigerianPhoneDigits(rawPhone)
  if (local.length < 4) return null
  const prefix = local.slice(0, 4)
  if (MTN_PREFIXES.has(prefix)) return getProductBySlug("mtn-nigeria") ?? null
  if (AIRTEL_PREFIXES.has(prefix))
    return getProductBySlug("airtel-nigeria") ?? null
  if (GLO_PREFIXES.has(prefix)) return getProductBySlug("glo-nigeria") ?? null
  if (NINE_MOBILE_PREFIXES.has(prefix))
    return getProductBySlug("9mobile-nigeria") ?? null
  return null
}

export function formatNigerianPhone(raw: string): string {
  const local = normalizeNigerianPhoneDigits(raw)
  if (local.length === 11) {
    return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`
  }
  return raw.trim()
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

export function calculateQuote(
  amount: number,
  currency: CurrencyCode,
  rates: { ngnPerCkb: number; usdPerCkb: number }
) {
  const ngnPerCkb = rates.ngnPerCkb > 0 ? rates.ngnPerCkb : DEFAULT_NGN_PER_CKB
  const usdPerCkb =
    rates.usdPerCkb > 0 ? rates.usdPerCkb : ngnPerCkb / UNITS_PER_USD.NGN
  const fee = faceFee(amount, currency)
  const total = amount + fee
  const principalNgn = toNgn(amount, currency, { ngnPerCkb, usdPerCkb })
  const totalNgn = toNgn(total, currency, { ngnPerCkb, usdPerCkb })
  const amountCkbNum = totalNgn / ngnPerCkb
  return {
    amount,
    fee,
    total,
    currency,
    amountNgn: principalNgn,
    feeNgn: Math.max(0, totalNgn - principalNgn),
    totalNgn,
    ngnPerCkb,
    usdPerCkb,
    fiatPerCkb:
      currency === "NGN" ? ngnPerCkb : usdPerCkb * UNITS_PER_USD[currency],
    amountCkb: amountCkbNum.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
  }
}
