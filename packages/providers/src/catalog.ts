import {
  SANDBOX_PENDING_PHONE,
  SANDBOX_POSTPAID_METER,
  SANDBOX_PREPAID_METER,
  SANDBOX_SMARTCARD,
  SANDBOX_SUCCESS_PHONE,
  SANDBOX_TIMEOUT_PHONE,
  type FiatCurrency,
  type MarketCountry,
  type Network,
  type Product,
} from "./types.ts"

export type ProductCatalogEntry = {
  id: Product
  label: string
  description: string
  recipientLabel: string
  recipientPlaceholder: string
  minAmountNgn: number
  maxAmountNgn: number
}

export type OperatorOption = {
  id: Network
  label: string
  shortLabel: string
  country?: MarketCountry
  currency?: FiatCurrency
}

export type VariationOption = {
  code: string
  label: string
  sublabel?: string
  amountNgn?: number
  faceAmount?: number
  currency?: FiatCurrency
  tag?: string
  usdFace?: number
}

export const DEFAULT_USD_TO_NGN = 1580

export type SandboxPreset = {
  id: string
  label: string
  badge: string
  description: string
  product: Product
  network: Network
  recipient: string
  variationCode?: string
  amountNgn: number
}

export const PRODUCT_CATALOG: readonly ProductCatalogEntry[] = [
  {
    id: "airtime",
    label: "Airtime",
    description: "Instant mobile recharge across supported carriers",
    recipientLabel: "Phone number",
    recipientPlaceholder: "08011111111",
    minAmountNgn: 50,
    maxAmountNgn: 50_000,
  },
  {
    id: "data",
    label: "Data",
    description: "Mobile data bundles settled only when activated",
    recipientLabel: "Phone number",
    recipientPlaceholder: "08011111111",
    minAmountNgn: 100,
    maxAmountNgn: 100_000,
  },
  {
    id: "electricity",
    label: "Electricity",
    description: "Prepaid meter tokens & postpaid electricity bills",
    recipientLabel: "Meter number",
    recipientPlaceholder: "1111111111111",
    minAmountNgn: 500,
    maxAmountNgn: 200_000,
  },
  {
    id: "tv",
    label: "Cable TV",
    description: "DStv, GOtv, StarTimes & Showmax subscriptions",
    recipientLabel: "Smartcard / IUC",
    recipientPlaceholder: "1212121212",
    minAmountNgn: 500,
    maxAmountNgn: 200_000,
  },
  {
    id: "esim",
    label: "eSIM",
    description: "Travel eSIM with a mock install code",
    recipientLabel: "Email for the QR code",
    recipientPlaceholder: "buyer@example.com",
    minAmountNgn: 1000,
    maxAmountNgn: 200_000,
  },
  {
    id: "gift-card",
    label: "Gift Card",
    description:
      "Digital voucher code, mocked until a gift-card partner is live",
    recipientLabel: "Delivery email",
    recipientPlaceholder: "buyer@example.com",
    minAmountNgn: 1000,
    maxAmountNgn: 200_000,
  },
] as const

const TELCO_OPTIONS: readonly OperatorOption[] = [
  {
    id: "mtn",
    label: "MTN Nigeria",
    shortLabel: "MTN",
    country: "ng",
    currency: "NGN",
  },
  {
    id: "airtel",
    label: "Airtel Nigeria",
    shortLabel: "Airtel",
    country: "ng",
    currency: "NGN",
  },
  {
    id: "glo",
    label: "Glo Mobile",
    shortLabel: "Glo",
    country: "ng",
    currency: "NGN",
  },
  {
    id: "etisalat",
    label: "9mobile",
    shortLabel: "9mobile",
    country: "ng",
    currency: "NGN",
  },
  {
    id: "mtn-ghana",
    label: "MTN Ghana",
    shortLabel: "MTN",
    country: "gh",
    currency: "GHS",
  },
  {
    id: "telecel-ghana",
    label: "Telecel Ghana",
    shortLabel: "Telecel",
    country: "gh",
    currency: "GHS",
  },
  {
    id: "airteltigo-ghana",
    label: "AirtelTigo Ghana",
    shortLabel: "AT",
    country: "gh",
    currency: "GHS",
  },
  {
    id: "safaricom",
    label: "Safaricom",
    shortLabel: "Safaricom",
    country: "ke",
    currency: "KES",
  },
  {
    id: "airtel-kenya",
    label: "Airtel Kenya",
    shortLabel: "Airtel",
    country: "ke",
    currency: "KES",
  },
  {
    id: "ee-uk",
    label: "EE",
    shortLabel: "EE",
    country: "gb",
    currency: "GBP",
  },
  {
    id: "o2-uk",
    label: "O2",
    shortLabel: "O2",
    country: "gb",
    currency: "GBP",
  },
  {
    id: "vodafone-uk",
    label: "Vodafone UK",
    shortLabel: "Vodafone",
    country: "gb",
    currency: "GBP",
  },
  {
    id: "three-uk",
    label: "Three",
    shortLabel: "Three",
    country: "gb",
    currency: "GBP",
  },
  {
    id: "orange-france",
    label: "Orange France",
    shortLabel: "Orange",
    country: "fr",
    currency: "EUR",
  },
  {
    id: "sfr-france",
    label: "SFR",
    shortLabel: "SFR",
    country: "fr",
    currency: "EUR",
  },
  {
    id: "bouygues-france",
    label: "Bouygues Telecom",
    shortLabel: "Bouygues",
    country: "fr",
    currency: "EUR",
  },
  {
    id: "free-france",
    label: "Free Mobile",
    shortLabel: "Free",
    country: "fr",
    currency: "EUR",
  },
]

const ELECTRICITY_OPTIONS: readonly OperatorOption[] = [
  {
    id: "ikeja-electric",
    label: "Ikeja Electric (IKEDC)",
    shortLabel: "Ikeja",
    country: "ng",
    currency: "NGN",
  },
  {
    id: "eko-electric",
    label: "Eko Electric (EKEDC)",
    shortLabel: "Eko",
    country: "ng",
    currency: "NGN",
  },
  {
    id: "abuja-electric",
    label: "Abuja Electric (AEDC)",
    shortLabel: "Abuja",
    country: "ng",
    currency: "NGN",
  },
  {
    id: "ibadan-electric",
    label: "Ibadan Electric (IBEDC)",
    shortLabel: "Ibadan",
    country: "ng",
    currency: "NGN",
  },
  {
    id: "enugu-electric",
    label: "Enugu Electric (EEDC)",
    shortLabel: "Enugu",
    country: "ng",
    currency: "NGN",
  },
  {
    id: "portharcourt-electric",
    label: "Port Harcourt (PHED)",
    shortLabel: "PHED",
    country: "ng",
    currency: "NGN",
  },
  {
    id: "kano-electric",
    label: "Kano Electric (KEDCO)",
    shortLabel: "Kano",
    country: "ng",
    currency: "NGN",
  },
  {
    id: "kaduna-electric",
    label: "Kaduna Electric (KAEDCO)",
    shortLabel: "Kaduna",
    country: "ng",
    currency: "NGN",
  },
  {
    id: "jos-electric",
    label: "Jos Electric (JED)",
    shortLabel: "Jos",
    country: "ng",
    currency: "NGN",
  },
  {
    id: "benin-electric",
    label: "Benin Electric (BEDC)",
    shortLabel: "Benin",
    country: "ng",
    currency: "NGN",
  },
  {
    id: "ecg-ghana",
    label: "ECG Ghana",
    shortLabel: "ECG",
    country: "gh",
    currency: "GHS",
  },
  {
    id: "kplc-kenya",
    label: "Kenya Power (KPLC)",
    shortLabel: "KPLC",
    country: "ke",
    currency: "KES",
  },
]

const TV_OPTIONS: readonly OperatorOption[] = [
  {
    id: "dstv",
    label: "DStv",
    shortLabel: "DStv",
    country: "ng",
    currency: "NGN",
  },
  {
    id: "gotv",
    label: "GOtv",
    shortLabel: "GOtv",
    country: "ng",
    currency: "NGN",
  },
  {
    id: "startimes",
    label: "StarTimes",
    shortLabel: "StarTimes",
    country: "ng",
    currency: "NGN",
  },
  {
    id: "showmax",
    label: "Showmax",
    shortLabel: "Showmax",
    country: "ng",
    currency: "NGN",
  },
  {
    id: "dstv-ghana",
    label: "DStv Ghana",
    shortLabel: "DStv",
    country: "gh",
    currency: "GHS",
  },
  {
    id: "dstv-kenya",
    label: "DStv Kenya",
    shortLabel: "DStv",
    country: "ke",
    currency: "KES",
  },
  {
    id: "gotv-kenya",
    label: "GOtv Kenya",
    shortLabel: "GOtv",
    country: "ke",
    currency: "KES",
  },
  {
    id: "sky-uk",
    label: "Sky TV",
    shortLabel: "Sky",
    country: "gb",
    currency: "GBP",
  },
  {
    id: "canal-plus",
    label: "Canal+",
    shortLabel: "Canal+",
    country: "fr",
    currency: "EUR",
  },
]

const ESIM_OPTIONS: readonly OperatorOption[] = [
  { id: "nigeria-esim", label: "Nigeria 5G eSIM", shortLabel: "Nigeria" },
  { id: "africa-esim", label: "Africa Regional eSIM", shortLabel: "Africa" },
  { id: "global-esim", label: "Global Travel eSIM", shortLabel: "Global" },
  { id: "europe-esim", label: "UK & Europe eSIM", shortLabel: "Europe" },
]

const GIFT_CARD_OPTIONS: readonly OperatorOption[] = [
  { id: "apple", label: "Apple Gift Card", shortLabel: "Apple" },
  { id: "amazon", label: "Amazon.com Gift Card", shortLabel: "Amazon" },
  { id: "steam", label: "Steam Wallet Code", shortLabel: "Steam" },
  { id: "playstation", label: "PlayStation Store", shortLabel: "PlayStation" },
  { id: "netflix", label: "Netflix Gift Card", shortLabel: "Netflix" },
  { id: "spotify", label: "Spotify Premium", shortLabel: "Spotify" },
  { id: "google-play", label: "Google Play", shortLabel: "Google Play" },
  { id: "uber", label: "Uber & Uber Eats", shortLabel: "Uber" },
  { id: "jumia", label: "Jumia Nigeria", shortLabel: "Jumia" },
  { id: "shoprite", label: "Shoprite Nigeria", shortLabel: "Shoprite" },
]

export const OPERATORS_BY_PRODUCT: Record<Product, readonly OperatorOption[]> =
  {
    airtime: TELCO_OPTIONS,
    data: TELCO_OPTIONS,
    electricity: ELECTRICITY_OPTIONS,
    tv: TV_OPTIONS,
    esim: ESIM_OPTIONS,
    "gift-card": GIFT_CARD_OPTIONS,
  }

export const DATA_VARIATIONS: Record<string, readonly VariationOption[]> = {
  mtn: [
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
  airtel: [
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
  glo: [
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
  etisalat: [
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
  "mtn-ghana": [
    {
      code: "gh-mtn-1gb",
      label: "1GB Daily",
      sublabel: "1 Day",
      faceAmount: 5,
      currency: "GHS",
    },
    {
      code: "gh-mtn-3gb",
      label: "3GB Weekly",
      sublabel: "7 Days",
      faceAmount: 15,
      currency: "GHS",
    },
    {
      code: "gh-mtn-10gb",
      label: "10GB Monthly",
      sublabel: "30 Days",
      faceAmount: 40,
      currency: "GHS",
      tag: "Best value",
    },
  ],
  "telecel-ghana": [
    {
      code: "gh-tel-1gb",
      label: "1.2GB",
      sublabel: "5 Days",
      faceAmount: 6,
      currency: "GHS",
    },
    {
      code: "gh-tel-4gb",
      label: "4GB",
      sublabel: "30 Days",
      faceAmount: 20,
      currency: "GHS",
    },
    {
      code: "gh-tel-12gb",
      label: "12GB",
      sublabel: "30 Days",
      faceAmount: 45,
      currency: "GHS",
    },
  ],
  "airteltigo-ghana": [
    {
      code: "gh-at-1gb",
      label: "1GB",
      sublabel: "3 Days",
      faceAmount: 4,
      currency: "GHS",
    },
    {
      code: "gh-at-5gb",
      label: "5GB",
      sublabel: "30 Days",
      faceAmount: 22,
      currency: "GHS",
    },
    {
      code: "gh-at-15gb",
      label: "15GB",
      sublabel: "30 Days",
      faceAmount: 50,
      currency: "GHS",
    },
  ],
  safaricom: [
    {
      code: "ke-saf-1gb",
      label: "1GB Daily",
      sublabel: "1 Day",
      faceAmount: 99,
      currency: "KES",
    },
    {
      code: "ke-saf-5gb",
      label: "5GB Monthly",
      sublabel: "30 Days",
      faceAmount: 500,
      currency: "KES",
    },
    {
      code: "ke-saf-15gb",
      label: "15GB Monthly",
      sublabel: "30 Days",
      faceAmount: 1000,
      currency: "KES",
      tag: "Best value",
    },
  ],
  "airtel-kenya": [
    {
      code: "ke-air-1gb",
      label: "1GB",
      sublabel: "1 Day",
      faceAmount: 50,
      currency: "KES",
    },
    {
      code: "ke-air-6gb",
      label: "6GB",
      sublabel: "30 Days",
      faceAmount: 500,
      currency: "KES",
    },
    {
      code: "ke-air-20gb",
      label: "20GB",
      sublabel: "30 Days",
      faceAmount: 1000,
      currency: "KES",
    },
  ],
  "ee-uk": [
    {
      code: "gb-ee-1gb",
      label: "1GB",
      sublabel: "30 Days",
      faceAmount: 5,
      currency: "GBP",
    },
    {
      code: "gb-ee-5gb",
      label: "5GB",
      sublabel: "30 Days",
      faceAmount: 12,
      currency: "GBP",
    },
    {
      code: "gb-ee-20gb",
      label: "20GB",
      sublabel: "30 Days",
      faceAmount: 20,
      currency: "GBP",
      tag: "Best value",
    },
  ],
  "o2-uk": [
    {
      code: "gb-o2-1gb",
      label: "1GB",
      sublabel: "30 Days",
      faceAmount: 6,
      currency: "GBP",
    },
    {
      code: "gb-o2-6gb",
      label: "6GB",
      sublabel: "30 Days",
      faceAmount: 13,
      currency: "GBP",
    },
    {
      code: "gb-o2-25gb",
      label: "25GB",
      sublabel: "30 Days",
      faceAmount: 22,
      currency: "GBP",
    },
  ],
  "vodafone-uk": [
    {
      code: "gb-vf-2gb",
      label: "2GB",
      sublabel: "30 Days",
      faceAmount: 8,
      currency: "GBP",
    },
    {
      code: "gb-vf-8gb",
      label: "8GB",
      sublabel: "30 Days",
      faceAmount: 15,
      currency: "GBP",
    },
    {
      code: "gb-vf-20gb",
      label: "20GB",
      sublabel: "30 Days",
      faceAmount: 20,
      currency: "GBP",
    },
  ],
  "three-uk": [
    {
      code: "gb-3-1gb",
      label: "1GB",
      sublabel: "30 Days",
      faceAmount: 5,
      currency: "GBP",
    },
    {
      code: "gb-3-10gb",
      label: "10GB",
      sublabel: "30 Days",
      faceAmount: 12,
      currency: "GBP",
    },
    {
      code: "gb-3-30gb",
      label: "30GB",
      sublabel: "30 Days",
      faceAmount: 20,
      currency: "GBP",
    },
  ],
  "orange-france": [
    {
      code: "fr-orange-1gb",
      label: "1 GB",
      sublabel: "7 Days",
      faceAmount: 5,
      currency: "EUR",
    },
    {
      code: "fr-orange-10gb",
      label: "10 GB",
      sublabel: "30 Days",
      faceAmount: 15,
      currency: "EUR",
    },
    {
      code: "fr-orange-30gb",
      label: "30 GB",
      sublabel: "30 Days",
      faceAmount: 25,
      currency: "EUR",
      tag: "Best value",
    },
  ],
  "sfr-france": [
    {
      code: "fr-sfr-2gb",
      label: "2 GB",
      sublabel: "7 Days",
      faceAmount: 6,
      currency: "EUR",
    },
    {
      code: "fr-sfr-10gb",
      label: "10 GB",
      sublabel: "30 Days",
      faceAmount: 15,
      currency: "EUR",
    },
    {
      code: "fr-sfr-40gb",
      label: "40 GB",
      sublabel: "30 Days",
      faceAmount: 25,
      currency: "EUR",
    },
  ],
  "bouygues-france": [
    {
      code: "fr-by-2gb",
      label: "2 GB",
      sublabel: "7 Days",
      faceAmount: 5,
      currency: "EUR",
    },
    {
      code: "fr-by-15gb",
      label: "15 GB",
      sublabel: "30 Days",
      faceAmount: 15,
      currency: "EUR",
    },
    {
      code: "fr-by-40gb",
      label: "40 GB",
      sublabel: "30 Days",
      faceAmount: 25,
      currency: "EUR",
    },
  ],
  "free-france": [
    {
      code: "fr-free-5gb",
      label: "5 GB",
      sublabel: "30 Days",
      faceAmount: 10,
      currency: "EUR",
    },
    {
      code: "fr-free-20gb",
      label: "20 GB",
      sublabel: "30 Days",
      faceAmount: 15,
      currency: "EUR",
    },
    {
      code: "fr-free-50gb",
      label: "50 GB",
      sublabel: "30 Days",
      faceAmount: 20,
      currency: "EUR",
    },
  ],
}

export const ELECTRICITY_VARIATIONS: readonly VariationOption[] = [
  {
    code: "prepaid",
    label: "Prepaid Meter",
    sublabel: "20-digit electricity token",
  },
  {
    code: "postpaid",
    label: "Postpaid Bill",
    sublabel: "Monthly meter bill payment",
  },
]

export const TV_VARIATIONS: Record<string, readonly VariationOption[]> = {
  dstv: [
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
  gotv: [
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
  startimes: [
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
  showmax: [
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
  "dstv-ghana": [
    {
      code: "gh-dstv-access",
      label: "DStv Access",
      sublabel: "1 Month",
      faceAmount: 70,
      currency: "GHS",
    },
    {
      code: "gh-dstv-compact",
      label: "DStv Compact",
      sublabel: "1 Month",
      faceAmount: 150,
      currency: "GHS",
      tag: "Popular",
    },
    {
      code: "gh-dstv-compact-plus",
      label: "DStv Compact Plus",
      sublabel: "1 Month",
      faceAmount: 250,
      currency: "GHS",
    },
  ],
  "dstv-kenya": [
    {
      code: "ke-dstv-access",
      label: "DStv Access",
      sublabel: "1 Month",
      faceAmount: 1500,
      currency: "KES",
    },
    {
      code: "ke-dstv-compact",
      label: "DStv Compact",
      sublabel: "1 Month",
      faceAmount: 3100,
      currency: "KES",
      tag: "Popular",
    },
    {
      code: "ke-dstv-premium",
      label: "DStv Premium",
      sublabel: "1 Month",
      faceAmount: 9500,
      currency: "KES",
    },
  ],
  "gotv-kenya": [
    {
      code: "ke-gotv-lite",
      label: "GOtv Lite",
      sublabel: "1 Month",
      faceAmount: 350,
      currency: "KES",
    },
    {
      code: "ke-gotv-plus",
      label: "GOtv Plus",
      sublabel: "1 Month",
      faceAmount: 1100,
      currency: "KES",
    },
    {
      code: "ke-gotv-supa",
      label: "GOtv Supa",
      sublabel: "1 Month",
      faceAmount: 1900,
      currency: "KES",
    },
  ],
  "sky-uk": [
    {
      code: "gb-sky-essential",
      label: "Sky Essential",
      sublabel: "1 Month",
      faceAmount: 20,
      currency: "GBP",
    },
    {
      code: "gb-sky-entertainment",
      label: "Sky Entertainment",
      sublabel: "1 Month",
      faceAmount: 35,
      currency: "GBP",
      tag: "Popular",
    },
    {
      code: "gb-sky-sports",
      label: "Sky Sports",
      sublabel: "1 Month",
      faceAmount: 50,
      currency: "GBP",
    },
  ],
  "canal-plus": [
    {
      code: "fr-canal-essentiel",
      label: "Canal+ Essentiel",
      sublabel: "1 Month",
      faceAmount: 20,
      currency: "EUR",
    },
    {
      code: "fr-canal-sport",
      label: "Canal+ Sport",
      sublabel: "1 Month",
      faceAmount: 30,
      currency: "EUR",
      tag: "Popular",
    },
    {
      code: "fr-canal-total",
      label: "Canal+ Total",
      sublabel: "1 Month",
      faceAmount: 45,
      currency: "EUR",
    },
  ],
}

export const SANDBOX_PRESETS: readonly SandboxPreset[] = [
  {
    id: "airtime-success",
    label: "Airtime Success",
    badge: "Settles",
    description: "Delivers immediately and reveals settlement preimage",
    product: "airtime",
    network: "mtn",
    recipient: SANDBOX_SUCCESS_PHONE,
    amountNgn: 500,
  },
  {
    id: "airtime-fail",
    label: "Auto-Refund Fail",
    badge: "Refunds",
    description: "Provider rejects delivery; hold invoice cancels atomically",
    product: "airtime",
    network: "mtn",
    recipient: "08099999999",
    amountNgn: 500,
  },
  {
    id: "airtime-pending",
    label: "Pending Timeout",
    badge: "Deadline Capture",
    description:
      "Stays pending until hold deadline, then captures & reconciles",
    product: "airtime",
    network: "airtel",
    recipient: SANDBOX_PENDING_PHONE,
    amountNgn: 500,
  },
  {
    id: "airtime-timeout",
    label: "Gateway Timeout",
    badge: "Retries",
    description: "Simulated gateway timeout; the same request is retried",
    product: "airtime",
    network: "glo",
    recipient: SANDBOX_TIMEOUT_PHONE,
    amountNgn: 500,
  },
  {
    id: "electricity-prepaid",
    label: "Prepaid Meter",
    badge: "20-digit Token",
    description: "Verifies meter & settles only once meter token issues",
    product: "electricity",
    network: "ikeja-electric",
    recipient: SANDBOX_PREPAID_METER,
    variationCode: "prepaid",
    amountNgn: 2000,
  },
  {
    id: "electricity-postpaid",
    label: "Postpaid Bill",
    badge: "Bill Receipt",
    description: "Postpaid utility bill confirmation & preimage receipt",
    product: "electricity",
    network: "eko-electric",
    recipient: SANDBOX_POSTPAID_METER,
    variationCode: "postpaid",
    amountNgn: 2500,
  },
  {
    id: "tv-dstv",
    label: "DStv Bouquet",
    badge: "Smartcard",
    description: "Verifies IUC smartcard & renews DStv Yanga",
    product: "tv",
    network: "dstv",
    recipient: SANDBOX_SMARTCARD,
    variationCode: "dstv-yanga",
    amountNgn: 5100,
  },
] as const

export const ESIM_VARIATIONS: Record<string, readonly VariationOption[]> = {
  "nigeria-esim": [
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
  "africa-esim": [
    {
      code: "af-1gb-7d",
      label: "1 GB · 7 Days",
      sublabel: "$5.00",
      amountNgn: 7900,
    },
    {
      code: "af-3gb-15d",
      label: "3 GB · 15 Days",
      sublabel: "$12.00",
      amountNgn: 18960,
    },
    {
      code: "af-5gb-30d",
      label: "5 GB · 30 Days",
      sublabel: "$19.00",
      amountNgn: 30020,
      tag: "Popular",
    },
    {
      code: "af-10gb-30d",
      label: "10 GB · 30 Days",
      sublabel: "$34.00",
      amountNgn: 53720,
    },
  ],
  "global-esim": [
    {
      code: "gl-1gb-7d",
      label: "1 GB · 7 Days",
      sublabel: "$7.00",
      amountNgn: 11060,
    },
    {
      code: "gl-3gb-15d",
      label: "3 GB · 15 Days",
      sublabel: "$16.00",
      amountNgn: 25280,
    },
    {
      code: "gl-5gb-30d",
      label: "5 GB · 30 Days",
      sublabel: "$24.00",
      amountNgn: 37920,
      tag: "Best value",
    },
    {
      code: "gl-10gb-30d",
      label: "10 GB · 30 Days",
      sublabel: "$42.00",
      amountNgn: 66360,
    },
    {
      code: "gl-20gb-30d",
      label: "20 GB · 30 Days",
      sublabel: "$68.00",
      amountNgn: 107440,
    },
  ],
  "europe-esim": [
    {
      code: "eu-3gb-15d",
      label: "3 GB · 15 Days",
      sublabel: "$7.00",
      amountNgn: 11060,
    },
    {
      code: "eu-5gb-30d",
      label: "5 GB · 30 Days",
      sublabel: "$10.00",
      amountNgn: 15800,
    },
    {
      code: "eu-10gb-30d",
      label: "10 GB · 30 Days",
      sublabel: "$17.00",
      amountNgn: 26860,
      tag: "Popular",
    },
    {
      code: "eu-20gb-30d",
      label: "20 GB · 30 Days",
      sublabel: "$28.00",
      amountNgn: 44240,
    },
  ],
}

function usdGiftVariations(
  faces: readonly number[]
): readonly VariationOption[] {
  return faces.map((usdFace) => ({
    code: `usd-${usdFace}`,
    label: `$${usdFace}`,
    amountNgn: usdFace * DEFAULT_USD_TO_NGN,
    usdFace,
  }))
}

const USD_GIFT_VARIATIONS = usdGiftVariations([5, 10, 25, 50, 100])
const USD_STREAMING_GIFT_VARIATIONS = usdGiftVariations([15, 25, 50, 100])
const NGN_VOUCHER_VARIATIONS: readonly VariationOption[] = [
  { code: "ngn-5000", label: "₦5,000", amountNgn: 5000 },
  { code: "ngn-10000", label: "₦10,000", amountNgn: 10000 },
  { code: "ngn-25000", label: "₦25,000", amountNgn: 25000 },
  { code: "ngn-50000", label: "₦50,000", amountNgn: 50000 },
]

export const GIFT_CARD_VARIATIONS: Record<string, readonly VariationOption[]> =
  {
    apple: USD_GIFT_VARIATIONS,
    amazon: USD_GIFT_VARIATIONS,
    steam: USD_GIFT_VARIATIONS,
    playstation: USD_GIFT_VARIATIONS.slice(1),
    netflix: USD_STREAMING_GIFT_VARIATIONS,
    spotify: usdGiftVariations([10, 30, 60]),
    "google-play": USD_GIFT_VARIATIONS,
    uber: USD_STREAMING_GIFT_VARIATIONS,
    jumia: NGN_VOUCHER_VARIATIONS,
    shoprite: NGN_VOUCHER_VARIATIONS,
  }

export function variationsForSelection(
  product: Product,
  network: Network
): readonly VariationOption[] {
  switch (product) {
    case "airtime":
      return []
    case "data":
      return DATA_VARIATIONS[network] ?? []
    case "electricity":
      return ELECTRICITY_VARIATIONS
    case "tv":
      return TV_VARIATIONS[network] ?? []
    case "esim":
      return ESIM_VARIATIONS[network] ?? []
    case "gift-card":
      return GIFT_CARD_VARIATIONS[network] ?? []
    default: {
      const exhaustive: never = product
      throw new Error(`unsupported product: ${String(exhaustive)}`)
    }
  }
}

export function operatorLabel(network: Network): string {
  for (const list of Object.values(OPERATORS_BY_PRODUCT)) {
    const match = list.find((item) => item.id === network)
    if (match !== undefined) return match.label
  }
  return network
}

export function networkCountry(network: Network): MarketCountry | "global" {
  for (const list of Object.values(OPERATORS_BY_PRODUCT)) {
    const match = list.find((item) => item.id === network)
    if (match?.country !== undefined) return match.country
  }
  if (
    network === "nigeria-esim" ||
    network === "jumia" ||
    network === "shoprite"
  ) {
    return "ng"
  }
  return "global"
}

export function networkCurrency(network: Network): FiatCurrency {
  for (const list of Object.values(OPERATORS_BY_PRODUCT)) {
    const match = list.find((item) => item.id === network)
    if (match?.currency !== undefined) return match.currency
  }
  if (network === "jumia" || network === "shoprite") return "NGN"
  return "USD"
}
