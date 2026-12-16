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
  exactFaceFee,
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

export const USD_TO_NGN = 1580
export const DEFAULT_NGN_PER_CKB = 16.5

const USD_GIFT_DENOMINATIONS: readonly GiftDenomination[] = [
  { code: "usd-5", label: "$5", amountNgn: 5, usdFace: 5 },
  { code: "usd-10", label: "$10", amountNgn: 10, usdFace: 10 },
  { code: "usd-25", label: "$25", amountNgn: 25, usdFace: 25 },
  { code: "usd-50", label: "$50", amountNgn: 50, usdFace: 50 },
  { code: "usd-100", label: "$100", amountNgn: 100, usdFace: 100 },
]

const NGN_VOUCHER_DENOMINATIONS: readonly GiftDenomination[] = [
  { code: "ngn-5000", label: "₦5,000", amountNgn: 5000 },
  { code: "ngn-10000", label: "₦10,000", amountNgn: 10000 },
  { code: "ngn-25000", label: "₦25,000", amountNgn: 25000 },
  { code: "ngn-50000", label: "₦50,000", amountNgn: 50000 },
]

const ELECTRICITY_AMOUNTS = [2000, 5000, 10000, 20000, 50000] as const
const ELECTRICITY_PLANS: readonly ProductPlan[] = [
  {
    code: "prepaid",
    label: "Prepaid Meter",
    sublabel: "20-digit electricity token",
    amountNgn: 5000,
  },
  {
    code: "postpaid",
    label: "Postpaid Bill",
    sublabel: "Monthly meter bill payment",
    amountNgn: 5000,
  },
]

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
    dataPlans: [
      {
        code: "mtn-10mb-100",
        label: "100MB Daily",
        sublabel: "1 Day",
        amountNgn: 100,
      },
      {
        code: "mtn-20hrs-1000",
        label: "1.5GB Monthly",
        sublabel: "30 Days",
        amountNgn: 1000,
      },
      {
        code: "mtn-3gb-1500",
        label: "3GB Monthly",
        sublabel: "30 Days",
        amountNgn: 1500,
      },
      {
        code: "mtn-data-3000",
        label: "10GB Monthly",
        sublabel: "30 Days",
        amountNgn: 3000,
        tag: "Best value",
      },
      {
        code: "mtn-20gb-5500",
        label: "20GB Monthly",
        sublabel: "30 Days",
        amountNgn: 5500,
      },
    ],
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
    dataPlans: [
      {
        code: "airt-500",
        label: "750MB Smart",
        sublabel: "14 Days",
        amountNgn: 500,
      },
      {
        code: "airt-1000",
        label: "1.5GB Monthly",
        sublabel: "30 Days",
        amountNgn: 1000,
      },
      {
        code: "airt-1500",
        label: "3GB Monthly",
        sublabel: "30 Days",
        amountNgn: 1500,
      },
      {
        code: "airt-3000",
        label: "10GB Monthly",
        sublabel: "30 Days",
        amountNgn: 3000,
        tag: "Popular",
      },
      {
        code: "airt-5000",
        label: "20GB Monthly",
        sublabel: "30 Days",
        amountNgn: 5000,
      },
    ],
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
    dataPlans: [
      {
        code: "glo500",
        label: "1.35GB Data",
        sublabel: "14 Days",
        amountNgn: 500,
      },
      {
        code: "glo1000",
        label: "2.9GB Data",
        sublabel: "30 Days",
        amountNgn: 1000,
      },
      {
        code: "glo2000",
        label: "5.8GB Data",
        sublabel: "30 Days",
        amountNgn: 2000,
        tag: "Best value",
      },
      {
        code: "glo4000",
        label: "14GB Data",
        sublabel: "30 Days",
        amountNgn: 4000,
      },
    ],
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
    dataPlans: [
      {
        code: "eti-500",
        label: "650MB Data",
        sublabel: "14 Days",
        amountNgn: 500,
      },
      {
        code: "eti-1000",
        label: "1.5GB Data",
        sublabel: "30 Days",
        amountNgn: 1000,
      },
      {
        code: "eti-2000",
        label: "4.5GB Data",
        sublabel: "30 Days",
        amountNgn: 2000,
      },
    ],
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
    plans: [
      {
        code: "ng-1gb-7d",
        label: "1 GB · 7 Days",
        sublabel: "$3.00",
        amountNgn: 4740,
      },
      {
        code: "ng-3gb-15d",
        label: "3 GB · 15 Days",
        sublabel: "$7.50",
        amountNgn: 11850,
      },
      {
        code: "ng-5gb-30d",
        label: "5 GB · 30 Days",
        sublabel: "$12.00",
        amountNgn: 18960,
        tag: "Popular",
      },
      {
        code: "ng-10gb-30d",
        label: "10 GB · 30 Days",
        sublabel: "$21.00",
        amountNgn: 33180,
      },
      {
        code: "ng-20gb-30d",
        label: "20 GB · 30 Days",
        sublabel: "$36.00",
        amountNgn: 56880,
      },
    ],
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
    denominations: USD_GIFT_DENOMINATIONS,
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
    denominations: USD_GIFT_DENOMINATIONS,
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
    denominations: USD_GIFT_DENOMINATIONS,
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
    denominations: USD_GIFT_DENOMINATIONS.slice(1),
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
    denominations: [
      { code: "usd-15", label: "$15", amountNgn: 15, usdFace: 15 },
      { code: "usd-25", label: "$25", amountNgn: 25, usdFace: 25 },
      { code: "usd-50", label: "$50", amountNgn: 50, usdFace: 50 },
      {
        code: "usd-100",
        label: "$100",
        amountNgn: 100,
        usdFace: 100,
      },
    ],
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
    denominations: [
      { code: "usd-10", label: "$10", amountNgn: 10, usdFace: 10 },
      { code: "usd-30", label: "$30", amountNgn: 30, usdFace: 30 },
      { code: "usd-60", label: "$60", amountNgn: 60, usdFace: 60 },
    ],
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
    denominations: USD_GIFT_DENOMINATIONS,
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
    denominations: [
      { code: "usd-15", label: "$15", amountNgn: 15, usdFace: 15 },
      { code: "usd-25", label: "$25", amountNgn: 25, usdFace: 25 },
      { code: "usd-50", label: "$50", amountNgn: 50, usdFace: 50 },
      {
        code: "usd-100",
        label: "$100",
        amountNgn: 100,
        usdFace: 100,
      },
    ],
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
    denominations: NGN_VOUCHER_DENOMINATIONS,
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
    denominations: NGN_VOUCHER_DENOMINATIONS,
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
    plans: [
      {
        code: "dstv-padi",
        label: "DStv Padi",
        sublabel: "1 Month",
        amountNgn: 3600,
      },
      {
        code: "dstv-yanga",
        label: "DStv Yanga",
        sublabel: "1 Month",
        amountNgn: 5100,
      },
      {
        code: "dstv-confam",
        label: "DStv Confam",
        sublabel: "1 Month",
        amountNgn: 9300,
        tag: "Popular",
      },
      {
        code: "dstv79",
        label: "DStv Compact",
        sublabel: "1 Month",
        amountNgn: 15700,
      },
    ],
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
    plans: [
      {
        code: "gotv-smallie",
        label: "GOtv Smallie",
        sublabel: "1 Month",
        amountNgn: 1575,
      },
      {
        code: "gotv-jinja",
        label: "GOtv Jinja",
        sublabel: "1 Month",
        amountNgn: 3300,
      },
      {
        code: "gotv-jolli",
        label: "GOtv Jolli",
        sublabel: "1 Month",
        amountNgn: 4850,
        tag: "Popular",
      },
      {
        code: "gotv-max",
        label: "GOtv Max",
        sublabel: "1 Month",
        amountNgn: 7200,
      },
    ],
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
    plans: [
      {
        code: "nova",
        label: "StarTimes Nova",
        sublabel: "1 Month",
        amountNgn: 1700,
      },
      {
        code: "basic",
        label: "StarTimes Basic",
        sublabel: "1 Month",
        amountNgn: 3300,
      },
      {
        code: "smart",
        label: "StarTimes Smart",
        sublabel: "1 Month",
        amountNgn: 4200,
      },
    ],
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
    plans: [
      {
        code: "mobile_only",
        label: "Showmax Entertainment",
        sublabel: "1 Month",
        amountNgn: 1600,
      },
      {
        code: "full",
        label: "Showmax Pro Mobile",
        sublabel: "1 Month",
        amountNgn: 3200,
        tag: "Live Sports",
      },
    ],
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
  network?: string,
  country?: CountryCode
): string | null {
  if (!product && !network) return null
  const pool = country ? productsForCountry(country) : STORE_PRODUCTS
  const matchesProduct = (item: StoreProduct) => {
    if (!product) return true
    if (product === "airtime" || product === "data") {
      return item.subCategory === "telco"
    }
    return item.subCategory === product
  }
  if (network) {
    const scoped = pool.find(
      (item) => item.backendNetwork === network && matchesProduct(item)
    )
    if (scoped) return scoped.slug
    const fallback = STORE_PRODUCTS.find(
      (item) => item.backendNetwork === network && matchesProduct(item)
    )
    if (fallback) return fallback.slug
  }
  switch (product) {
    case "airtime":
    case "data":
      return (
        pool.find((item) => item.subCategory === "telco")?.slug ?? "mtn-nigeria"
      )
    case "electricity":
      return (
        pool.find((item) => item.subCategory === "electricity")?.slug ??
        "ikeja-electric"
      )
    case "tv":
      return pool.find((item) => item.subCategory === "tv")?.slug ?? "dstv"
    case "esim":
      return (
        pool.find((item) => item.subCategory === "esim")?.slug ?? "nigeria-esim"
      )
    case "gift-card":
      return "amazon-gift-card"
    default:
      return null
  }
}

export function brandLabelForOrder(
  product: Product,
  network: Network,
  currency?: string
): string {
  const expectedSub =
    product === "airtime" || product === "data" ? "telco" : product
  if (currency) {
    const match = STORE_PRODUCTS.find(
      (item) =>
        productCurrency(item) === currency &&
        item.backendNetwork === network &&
        item.subCategory === expectedSub
    )
    if (match) return match.name
  }
  const fallback = STORE_PRODUCTS.find(
    (item) =>
      item.backendNetwork === network && item.subCategory === expectedSub
  )
  return fallback?.name ?? network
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

const SHANNONS_PER_CKB = 100_000_000n
const RATE_SCALE = 100_000_000n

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
  rates: { ngnPerCkb: number; usdPerCkb: number }
) {
  const ngnPerCkb = rates.ngnPerCkb > 0 ? rates.ngnPerCkb : DEFAULT_NGN_PER_CKB
  const usdPerCkb =
    rates.usdPerCkb > 0 ? rates.usdPerCkb : ngnPerCkb / UNITS_PER_USD.NGN
  const principalNgn = toNgn(amount, currency, { ngnPerCkb, usdPerCkb })
  const feeNgn = Math.ceil(principalNgn * 0.02)
  const totalNgn = principalNgn + feeNgn
  const scaledRate = BigInt(Math.max(1, Math.round(ngnPerCkb * 1e8)))
  const amountShannons = ceilingDiv(
    BigInt(totalNgn) * SHANNONS_PER_CKB * RATE_SCALE,
    scaledRate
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
    fiatPerCkb:
      currency === "NGN" ? ngnPerCkb : usdPerCkb * UNITS_PER_USD[currency],
    amountShannons: amountShannons.toString(),
    amountCkb: formatCkbFromShannons(amountShannons),
  }
}
