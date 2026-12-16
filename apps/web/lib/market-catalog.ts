import type { Network, Product } from "@workspace/providers/types"

import type { CountryCode, CurrencyCode } from "./markets"
import type { ProductPlan, StoreProduct } from "./store-catalog"

type TelcoInput = {
  slug: string
  name: string
  shortName: string
  country: string
  market: CountryCode
  currency: CurrencyCode
  image: string
  description: string
  badge?: string
  backendNetwork: Network
  quick: readonly number[]
  min: number
  max: number
  plans: readonly ProductPlan[]
}

function telco(input: TelcoInput): StoreProduct {
  return {
    slug: input.slug,
    name: input.name,
    shortName: input.shortName,
    category: "phone-refill",
    subCategory: "telco",
    country: input.country,
    market: input.market,
    currency: input.currency,
    image: input.image,
    badge: input.badge,
    description: input.description,
    deliveryMethod: "Direct carrier top-up",
    quickAmountsNgn: input.quick,
    minAmountNgn: input.min,
    maxAmountNgn: input.max,
    dataPlans: input.plans,
    backendProduct: "airtime",
    backendNetwork: input.backendNetwork,
  }
}

function bill(input: {
  slug: string
  name: string
  shortName: string
  country: string
  market: CountryCode
  currency: CurrencyCode
  image: string
  description: string
  badge?: string
  subCategory: "electricity" | "tv"
  backendProduct: Product
  backendNetwork: Network
  quick?: readonly number[]
  min?: number
  max?: number
  plans: readonly ProductPlan[]
  deliveryMethod: string
}): StoreProduct {
  return {
    slug: input.slug,
    name: input.name,
    shortName: input.shortName,
    category: "bills",
    subCategory: input.subCategory,
    country: input.country,
    market: input.market,
    currency: input.currency,
    image: input.image,
    badge: input.badge,
    description: input.description,
    deliveryMethod: input.deliveryMethod,
    quickAmountsNgn: input.quick,
    minAmountNgn: input.min,
    maxAmountNgn: input.max,
    plans: input.plans,
    backendProduct: input.backendProduct,
    backendNetwork: input.backendNetwork,
  }
}

const GH_QUICK = [5, 10, 20, 50, 100] as const
const KE_QUICK = [50, 100, 200, 500, 1000] as const
const EU_QUICK = [5, 10, 15, 20, 30] as const

export const EXTRA_STORE_PRODUCTS: readonly StoreProduct[] = [
  telco({
    slug: "mtn-ghana",
    name: "MTN Ghana",
    shortName: "MTN",
    country: "Ghana",
    market: "gh",
    currency: "GHS",
    image: "/brands/mtn.svg",
    badge: "Popular",
    description: "Airtime and data for MTN Ghana lines.",
    backendNetwork: "mtn",
    quick: GH_QUICK,
    min: 1,
    max: 500,
    plans: [
      {
        code: "gh-mtn-1gb",
        label: "1GB Daily",
        sublabel: "1 Day",
        amountNgn: 5,
      },
      {
        code: "gh-mtn-3gb",
        label: "3GB Weekly",
        sublabel: "7 Days",
        amountNgn: 15,
      },
      {
        code: "gh-mtn-10gb",
        label: "10GB Monthly",
        sublabel: "30 Days",
        amountNgn: 40,
        tag: "Best value",
      },
    ],
  }),
  telco({
    slug: "telecel-ghana",
    name: "Telecel Ghana",
    shortName: "Telecel",
    country: "Ghana",
    market: "gh",
    currency: "GHS",
    image: "/brands/telecel.svg",
    description: "Telecel Ghana (formerly Vodafone) airtime and data bundles.",
    backendNetwork: "airtel",
    quick: GH_QUICK,
    min: 1,
    max: 500,
    plans: [
      { code: "gh-tel-1gb", label: "1.2GB", sublabel: "5 Days", amountNgn: 6 },
      { code: "gh-tel-4gb", label: "4GB", sublabel: "30 Days", amountNgn: 20 },
      {
        code: "gh-tel-12gb",
        label: "12GB",
        sublabel: "30 Days",
        amountNgn: 45,
      },
    ],
  }),
  telco({
    slug: "airteltigo-ghana",
    name: "AirtelTigo Ghana",
    shortName: "AT",
    country: "Ghana",
    market: "gh",
    currency: "GHS",
    image: "/brands/airteltigo.svg",
    description: "AirtelTigo Ghana airtime and data bundles.",
    backendNetwork: "etisalat",
    quick: GH_QUICK,
    min: 1,
    max: 500,
    plans: [
      { code: "gh-at-1gb", label: "1GB", sublabel: "3 Days", amountNgn: 4 },
      { code: "gh-at-5gb", label: "5GB", sublabel: "30 Days", amountNgn: 22 },
      { code: "gh-at-15gb", label: "15GB", sublabel: "30 Days", amountNgn: 50 },
    ],
  }),
  bill({
    slug: "ecg-ghana",
    name: "ECG Ghana",
    shortName: "ECG",
    country: "Ghana",
    market: "gh",
    currency: "GHS",
    image: "/brands/ecg.svg",
    badge: "Popular",
    description: "Electricity Company of Ghana prepaid meter tokens.",
    subCategory: "electricity",
    backendProduct: "electricity",
    backendNetwork: "ikeja-electric",
    quick: [20, 50, 100, 200],
    min: 10,
    max: 1500,
    plans: [
      {
        code: "prepaid",
        label: "Prepaid meter",
        sublabel: "Token",
        amountNgn: 50,
      },
      {
        code: "postpaid",
        label: "Postpaid bill",
        sublabel: "Monthly",
        amountNgn: 50,
      },
    ],
    deliveryMethod: "Instant meter token",
  }),
  bill({
    slug: "dstv-ghana",
    name: "DStv Ghana",
    shortName: "DStv",
    country: "Ghana",
    market: "gh",
    currency: "GHS",
    image: "/brands/dstv.svg",
    description: "Renew a DStv Ghana bouquet with the smartcard number.",
    subCategory: "tv",
    backendProduct: "tv",
    backendNetwork: "dstv",
    plans: [
      {
        code: "gh-dstv-access",
        label: "DStv Access",
        sublabel: "1 Month",
        amountNgn: 70,
      },
      {
        code: "gh-dstv-compact",
        label: "DStv Compact",
        sublabel: "1 Month",
        amountNgn: 150,
        tag: "Popular",
      },
      {
        code: "gh-dstv-compact-plus",
        label: "DStv Compact Plus",
        sublabel: "1 Month",
        amountNgn: 250,
      },
    ],
    deliveryMethod: "Direct smartcard activation",
  }),
  telco({
    slug: "safaricom",
    name: "Safaricom",
    shortName: "Safaricom",
    country: "Kenya",
    market: "ke",
    currency: "KES",
    image: "/brands/safaricom.svg",
    badge: "Popular",
    description: "Safaricom airtime and data bundles.",
    backendNetwork: "mtn",
    quick: KE_QUICK,
    min: 10,
    max: 10000,
    plans: [
      {
        code: "ke-saf-1gb",
        label: "1GB Daily",
        sublabel: "1 Day",
        amountNgn: 99,
      },
      {
        code: "ke-saf-5gb",
        label: "5GB Monthly",
        sublabel: "30 Days",
        amountNgn: 500,
      },
      {
        code: "ke-saf-15gb",
        label: "15GB Monthly",
        sublabel: "30 Days",
        amountNgn: 1000,
        tag: "Best value",
      },
    ],
  }),
  telco({
    slug: "airtel-kenya",
    name: "Airtel Kenya",
    shortName: "Airtel",
    country: "Kenya",
    market: "ke",
    currency: "KES",
    image: "/brands/airtel.svg",
    description: "Airtel Kenya airtime and data bundles.",
    backendNetwork: "airtel",
    quick: KE_QUICK,
    min: 10,
    max: 10000,
    plans: [
      { code: "ke-air-1gb", label: "1GB", sublabel: "1 Day", amountNgn: 50 },
      { code: "ke-air-6gb", label: "6GB", sublabel: "30 Days", amountNgn: 500 },
      {
        code: "ke-air-20gb",
        label: "20GB",
        sublabel: "30 Days",
        amountNgn: 1000,
      },
    ],
  }),
  bill({
    slug: "kplc-kenya",
    name: "Kenya Power (KPLC)",
    shortName: "KPLC",
    country: "Kenya",
    market: "ke",
    currency: "KES",
    image: "/brands/kplc.svg",
    badge: "Popular",
    description: "Kenya Power prepaid tokens and postpaid bills.",
    subCategory: "electricity",
    backendProduct: "electricity",
    backendNetwork: "eko-electric",
    quick: [200, 500, 1000, 2000],
    min: 100,
    max: 15000,
    plans: [
      {
        code: "prepaid",
        label: "Prepaid token",
        sublabel: "Meter",
        amountNgn: 500,
      },
      {
        code: "postpaid",
        label: "Postpaid bill",
        sublabel: "Monthly",
        amountNgn: 500,
      },
    ],
    deliveryMethod: "Instant meter token",
  }),
  bill({
    slug: "dstv-kenya",
    name: "DStv Kenya",
    shortName: "DStv",
    country: "Kenya",
    market: "ke",
    currency: "KES",
    image: "/brands/dstv.svg",
    description: "Renew DStv Kenya with the smartcard number.",
    subCategory: "tv",
    backendProduct: "tv",
    backendNetwork: "dstv",
    plans: [
      {
        code: "ke-dstv-access",
        label: "DStv Access",
        sublabel: "1 Month",
        amountNgn: 1500,
      },
      {
        code: "ke-dstv-compact",
        label: "DStv Compact",
        sublabel: "1 Month",
        amountNgn: 3100,
        tag: "Popular",
      },
      {
        code: "ke-dstv-premium",
        label: "DStv Premium",
        sublabel: "1 Month",
        amountNgn: 9500,
      },
    ],
    deliveryMethod: "Direct smartcard activation",
  }),
  bill({
    slug: "gotv-kenya",
    name: "GOtv Kenya",
    shortName: "GOtv",
    country: "Kenya",
    market: "ke",
    currency: "KES",
    image: "/brands/gotv.svg",
    description: "GOtv Kenya bouquet renewal.",
    subCategory: "tv",
    backendProduct: "tv",
    backendNetwork: "gotv",
    plans: [
      {
        code: "ke-gotv-lite",
        label: "GOtv Lite",
        sublabel: "1 Month",
        amountNgn: 350,
      },
      {
        code: "ke-gotv-plus",
        label: "GOtv Plus",
        sublabel: "1 Month",
        amountNgn: 1100,
      },
      {
        code: "ke-gotv-supa",
        label: "GOtv Supa",
        sublabel: "1 Month",
        amountNgn: 1900,
      },
    ],
    deliveryMethod: "Direct smartcard activation",
  }),
  telco({
    slug: "ee-uk",
    name: "EE",
    shortName: "EE",
    country: "United Kingdom",
    market: "gb",
    currency: "GBP",
    image: "/brands/ee.svg",
    badge: "Popular",
    description: "EE UK pay-as-you-go credit and data.",
    backendNetwork: "mtn",
    quick: EU_QUICK,
    min: 5,
    max: 95,
    plans: [
      { code: "gb-ee-1gb", label: "1GB", sublabel: "30 Days", amountNgn: 5 },
      { code: "gb-ee-5gb", label: "5GB", sublabel: "30 Days", amountNgn: 12 },
      {
        code: "gb-ee-20gb",
        label: "20GB",
        sublabel: "30 Days",
        amountNgn: 20,
        tag: "Best value",
      },
    ],
  }),
  telco({
    slug: "o2-uk",
    name: "O2",
    shortName: "O2",
    country: "United Kingdom",
    market: "gb",
    currency: "GBP",
    image: "/brands/o2.svg",
    description: "O2 UK top-up credit and data bundles.",
    backendNetwork: "airtel",
    quick: EU_QUICK,
    min: 5,
    max: 95,
    plans: [
      { code: "gb-o2-1gb", label: "1GB", sublabel: "30 Days", amountNgn: 6 },
      { code: "gb-o2-6gb", label: "6GB", sublabel: "30 Days", amountNgn: 13 },
      { code: "gb-o2-25gb", label: "25GB", sublabel: "30 Days", amountNgn: 22 },
    ],
  }),
  telco({
    slug: "vodafone-uk",
    name: "Vodafone UK",
    shortName: "Vodafone",
    country: "United Kingdom",
    market: "gb",
    currency: "GBP",
    image: "/brands/vodafone.svg",
    description: "Vodafone UK pay-as-you-go credit and Big Value Bundles.",
    backendNetwork: "glo",
    quick: EU_QUICK,
    min: 5,
    max: 95,
    plans: [
      { code: "gb-vf-2gb", label: "2GB", sublabel: "30 Days", amountNgn: 8 },
      { code: "gb-vf-8gb", label: "8GB", sublabel: "30 Days", amountNgn: 15 },
      { code: "gb-vf-20gb", label: "20GB", sublabel: "30 Days", amountNgn: 20 },
    ],
  }),
  telco({
    slug: "three-uk",
    name: "Three",
    shortName: "Three",
    country: "United Kingdom",
    market: "gb",
    currency: "GBP",
    image: "/brands/three.svg",
    description: "Three UK top-up and data.",
    backendNetwork: "etisalat",
    quick: EU_QUICK,
    min: 5,
    max: 95,
    plans: [
      { code: "gb-3-1gb", label: "1GB", sublabel: "30 Days", amountNgn: 5 },
      { code: "gb-3-10gb", label: "10GB", sublabel: "30 Days", amountNgn: 12 },
      { code: "gb-3-30gb", label: "30GB", sublabel: "30 Days", amountNgn: 20 },
    ],
  }),
  bill({
    slug: "sky-uk",
    name: "Sky TV",
    shortName: "Sky",
    country: "United Kingdom",
    market: "gb",
    currency: "GBP",
    image: "/brands/sky.svg",
    badge: "Popular",
    description: "Sky TV subscription credit for a UK viewing card.",
    subCategory: "tv",
    backendProduct: "tv",
    backendNetwork: "dstv",
    plans: [
      {
        code: "gb-sky-essential",
        label: "Sky Essential",
        sublabel: "1 Month",
        amountNgn: 20,
      },
      {
        code: "gb-sky-entertainment",
        label: "Sky Entertainment",
        sublabel: "1 Month",
        amountNgn: 35,
        tag: "Popular",
      },
      {
        code: "gb-sky-sports",
        label: "Sky Sports",
        sublabel: "1 Month",
        amountNgn: 50,
      },
    ],
    deliveryMethod: "Direct viewing-card credit",
  }),
  telco({
    slug: "orange-france",
    name: "Orange France",
    shortName: "Orange",
    country: "France",
    market: "fr",
    currency: "EUR",
    image: "/brands/orange.svg",
    badge: "Popular",
    description: "Orange France airtime top-ups and 5G data bundles.",
    backendNetwork: "mtn",
    quick: EU_QUICK,
    min: 5,
    max: 110,
    plans: [
      {
        code: "fr-orange-1gb",
        label: "1 GB",
        sublabel: "7 Days",
        amountNgn: 5,
      },
      {
        code: "fr-orange-10gb",
        label: "10 GB",
        sublabel: "30 Days",
        amountNgn: 15,
      },
      {
        code: "fr-orange-30gb",
        label: "30 GB",
        sublabel: "30 Days",
        amountNgn: 25,
        tag: "Best value",
      },
    ],
  }),
  telco({
    slug: "sfr-france",
    name: "SFR",
    shortName: "SFR",
    country: "France",
    market: "fr",
    currency: "EUR",
    image: "/brands/sfr.svg",
    description: "SFR France prepaid airtime and data bundles.",
    backendNetwork: "airtel",
    quick: EU_QUICK,
    min: 5,
    max: 110,
    plans: [
      { code: "fr-sfr-2gb", label: "2 GB", sublabel: "7 Days", amountNgn: 6 },
      {
        code: "fr-sfr-10gb",
        label: "10 GB",
        sublabel: "30 Days",
        amountNgn: 15,
      },
      {
        code: "fr-sfr-40gb",
        label: "40 GB",
        sublabel: "30 Days",
        amountNgn: 25,
      },
    ],
  }),
  telco({
    slug: "bouygues-france",
    name: "Bouygues Telecom",
    shortName: "Bouygues",
    country: "France",
    market: "fr",
    currency: "EUR",
    image: "/brands/bouygues.svg",
    description: "Bouygues Telecom France mobile credit and data plans.",
    backendNetwork: "glo",
    quick: EU_QUICK,
    min: 5,
    max: 110,
    plans: [
      { code: "fr-by-2gb", label: "2 GB", sublabel: "7 Days", amountNgn: 5 },
      {
        code: "fr-by-15gb",
        label: "15 GB",
        sublabel: "30 Days",
        amountNgn: 15,
      },
      {
        code: "fr-by-40gb",
        label: "40 GB",
        sublabel: "30 Days",
        amountNgn: 25,
      },
    ],
  }),
  telco({
    slug: "free-france",
    name: "Free Mobile",
    shortName: "Free",
    country: "France",
    market: "fr",
    currency: "EUR",
    image: "/brands/free.svg",
    description: "Free Mobile France prepaid credit and data packages.",
    backendNetwork: "etisalat",
    quick: EU_QUICK,
    min: 5,
    max: 110,
    plans: [
      {
        code: "fr-free-5gb",
        label: "5 GB",
        sublabel: "30 Days",
        amountNgn: 10,
      },
      {
        code: "fr-free-20gb",
        label: "20 GB",
        sublabel: "30 Days",
        amountNgn: 15,
      },
      {
        code: "fr-free-50gb",
        label: "50 GB",
        sublabel: "30 Days",
        amountNgn: 20,
      },
    ],
  }),
  bill({
    slug: "canal-plus",
    name: "Canal+",
    shortName: "Canal+",
    country: "France",
    market: "fr",
    currency: "EUR",
    image: "/brands/canal.svg",
    badge: "Popular",
    description: "Canal+ subscription renewal for a French subscriber number.",
    subCategory: "tv",
    backendProduct: "tv",
    backendNetwork: "dstv",
    plans: [
      {
        code: "fr-canal-essentiel",
        label: "Canal+ Essentiel",
        sublabel: "1 Month",
        amountNgn: 20,
      },
      {
        code: "fr-canal-sport",
        label: "Canal+ Sport",
        sublabel: "1 Month",
        amountNgn: 30,
        tag: "Popular",
      },
      {
        code: "fr-canal-total",
        label: "Canal+ Total",
        sublabel: "1 Month",
        amountNgn: 45,
      },
    ],
    deliveryMethod: "Direct subscription activation",
  }),
]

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
