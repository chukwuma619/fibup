import {
  ELECTRICITY_VARIATIONS,
  variationsForSelection,
  type VariationOption,
} from "@workspace/providers/catalog"

import {
  detectCarrierSummary,
  productAvailableIn,
  type GiftDenomination,
  type ProductPlan,
  type StoreProduct,
} from "./catalog-index"
import { EXTRA_STORE_PRODUCTS } from "./market-catalog"
import type { CountryCode } from "./markets"

export {
  DEFAULT_NGN_PER_CKB,
  LEGACY_NETWORK_SLUG_MAP,
  PRODUCT_MARKET_BY_SLUG,
  STORE_CATEGORIES,
  brandLabelForOrder,
  calculateQuote,
  carrierSlugForPhone,
  detectCarrierSummary,
  dialCode,
  formatLocalPhone,
  isSlugAvailableInCountry,
  localPhoneDigits,
  normalizeNigerianPhoneDigits,
  phoneIsValid,
  phonePlaceholder,
  priceRangeLabel,
  productAvailableIn,
  productCurrency,
  productDisplayName,
  resolveMarketRouteForOrder,
  resolveSlugFromLegacyQuery,
  type CarrierSummary,
  type ProductPlan,
  type StoreCategory,
  type StoreProduct,
} from "./catalog-index"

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
    amountNgn: variation.faceAmount ?? variation.amountNgn ?? defaultAmountNgn,
    ...(variation.tag !== undefined ? { tag: variation.tag } : {}),
  }))
}

function toGiftDenominations(
  variations: readonly VariationOption[]
): readonly GiftDenomination[] {
  return variations.map((variation) => ({
    code: variation.code,
    label: variation.label,
    amountNgn: variation.usdFace ?? variation.amountNgn ?? 0,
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
    currency: "USD",
    image: "/brands/esim-africa.svg",
    description:
      "Seamless roaming across Nigeria, Ghana, Kenya, South Africa, Egypt, Morocco, and 20+ African destinations.",
    deliveryMethod: "Instant eSIM QR & activation code",
    backendProduct: "esim",
    backendNetwork: "africa-esim",
    plans: [
      {
        code: "af-1gb-7d",
        label: "1 GB · 7 Days",
        sublabel: "$5",
        amountNgn: 5,
      },
      {
        code: "af-3gb-15d",
        label: "3 GB · 15 Days",
        sublabel: "$12",
        amountNgn: 12,
      },
      {
        code: "af-5gb-30d",
        label: "5 GB · 30 Days",
        sublabel: "$19",
        amountNgn: 19,
        tag: "Popular",
      },
      {
        code: "af-10gb-30d",
        label: "10 GB · 30 Days",
        sublabel: "$34",
        amountNgn: 34,
      },
    ],
  },
  {
    slug: "global-esim",
    name: "Global Travel eSIM",
    shortName: "Global eSIM",
    category: "esim",
    subCategory: "esim",
    country: "140+ Countries",
    currency: "USD",
    image: "/brands/esim-global.svg",
    badge: "140+ Countries",
    description:
      "One travel eSIM for 140+ countries worldwide. Stay connected the moment you land with zero roaming surprises.",
    deliveryMethod: "Instant eSIM QR & activation code",
    backendProduct: "esim",
    backendNetwork: "global-esim",
    plans: [
      {
        code: "gl-1gb-7d",
        label: "1 GB · 7 Days",
        sublabel: "$7",
        amountNgn: 7,
      },
      {
        code: "gl-3gb-15d",
        label: "3 GB · 15 Days",
        sublabel: "$16",
        amountNgn: 16,
      },
      {
        code: "gl-5gb-30d",
        label: "5 GB · 30 Days",
        sublabel: "$24",
        amountNgn: 24,
        tag: "Best value",
      },
      {
        code: "gl-10gb-30d",
        label: "10 GB · 30 Days",
        sublabel: "$42",
        amountNgn: 42,
      },
      {
        code: "gl-20gb-30d",
        label: "20 GB · 30 Days",
        sublabel: "$68",
        amountNgn: 68,
      },
    ],
  },
  {
    slug: "uk-europe-esim",
    name: "UK & Europe 5G eSIM",
    shortName: "UK & Europe",
    category: "esim",
    subCategory: "esim",
    country: "38 Countries",
    currency: "USD",
    image: "/brands/esim-europe.svg",
    description:
      "High-speed 5G coverage across the United Kingdom and 37 European destinations with instant QR setup.",
    deliveryMethod: "Instant eSIM QR & activation code",
    backendProduct: "esim",
    backendNetwork: "europe-esim",
    plans: [
      {
        code: "eu-3gb-15d",
        label: "3 GB · 15 Days",
        sublabel: "$7",
        amountNgn: 7,
      },
      {
        code: "eu-5gb-30d",
        label: "5 GB · 30 Days",
        sublabel: "$10",
        amountNgn: 10,
      },
      {
        code: "eu-10gb-30d",
        label: "10 GB · 30 Days",
        sublabel: "$17",
        amountNgn: 17,
        tag: "Popular",
      },
      {
        code: "eu-20gb-30d",
        label: "20 GB · 30 Days",
        sublabel: "$28",
        amountNgn: 28,
      },
    ],
  },

  // Gift Cards
  {
    slug: "apple-gift-card",
    name: "Apple Gift Card",
    shortName: "Apple",
    category: "gift-cards",
    subCategory: "gift-card",
    country: "United States · USD",
    currency: "USD",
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
    currency: "USD",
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
    currency: "USD",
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
    currency: "USD",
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
    currency: "USD",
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
    currency: "USD",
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
    currency: "USD",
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
    currency: "USD",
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
    maxAmountNgn: 200000,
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
    maxAmountNgn: 200000,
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
    maxAmountNgn: 200000,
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

export function productsForCountry(country: CountryCode): StoreProduct[] {
  return STORE_PRODUCTS.filter((product) =>
    productAvailableIn(product, country)
  )
}

export function getProductBySlug(slug: string): StoreProduct | undefined {
  return STORE_PRODUCTS.find((item) => item.slug === slug)
}

export function detectCarrier(
  country: CountryCode,
  rawPhone: string
): StoreProduct | null {
  const summary = detectCarrierSummary(country, rawPhone)
  if (!summary) return null
  return getProductBySlug(summary.slug) ?? null
}
