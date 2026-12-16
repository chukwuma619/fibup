import {
  ELECTRICITY_VARIATIONS,
  variationsForSelection,
  type VariationOption,
} from "@workspace/providers/catalog"
import type { Network, Product } from "@workspace/providers/types"

import type { CountryCode, CurrencyCode } from "./markets"
import type { ProductPlan, StoreProduct } from "./catalog-index"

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
}

function plansFromCatalog(
  variations: readonly VariationOption[],
  defaultAmount = 0
): readonly ProductPlan[] {
  return variations.map((variation) => ({
    code: variation.code,
    label: variation.label,
    ...(variation.sublabel !== undefined
      ? { sublabel: variation.sublabel }
      : {}),
    amountNgn: variation.faceAmount ?? variation.amountNgn ?? defaultAmount,
    ...(variation.tag !== undefined ? { tag: variation.tag } : {}),
  }))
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
    dataPlans: plansFromCatalog(
      variationsForSelection("data", input.backendNetwork)
    ),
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
  defaultPlanAmount?: number
  deliveryMethod: string
}): StoreProduct {
  const variations =
    input.backendProduct === "electricity"
      ? ELECTRICITY_VARIATIONS
      : variationsForSelection("tv", input.backendNetwork)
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
    plans: plansFromCatalog(variations, input.defaultPlanAmount),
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
    backendNetwork: "mtn-ghana",
    quick: GH_QUICK,
    min: 1,
    max: 500,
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
    backendNetwork: "telecel-ghana",
    quick: GH_QUICK,
    min: 1,
    max: 500,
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
    backendNetwork: "airteltigo-ghana",
    quick: GH_QUICK,
    min: 1,
    max: 500,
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
    backendNetwork: "ecg-ghana",
    quick: [20, 50, 100, 200],
    min: 10,
    max: 1500,
    defaultPlanAmount: 50,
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
    backendNetwork: "dstv-ghana",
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
    backendNetwork: "safaricom",
    quick: KE_QUICK,
    min: 10,
    max: 10000,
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
    backendNetwork: "airtel-kenya",
    quick: KE_QUICK,
    min: 10,
    max: 10000,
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
    backendNetwork: "kplc-kenya",
    quick: [200, 500, 1000, 2000],
    min: 100,
    max: 15000,
    defaultPlanAmount: 500,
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
    backendNetwork: "dstv-kenya",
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
    backendNetwork: "gotv-kenya",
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
    backendNetwork: "ee-uk",
    quick: EU_QUICK,
    min: 5,
    max: 95,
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
    backendNetwork: "o2-uk",
    quick: EU_QUICK,
    min: 5,
    max: 95,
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
    backendNetwork: "vodafone-uk",
    quick: EU_QUICK,
    min: 5,
    max: 95,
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
    backendNetwork: "three-uk",
    quick: EU_QUICK,
    min: 5,
    max: 95,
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
    backendNetwork: "sky-uk",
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
    backendNetwork: "orange-france",
    quick: EU_QUICK,
    min: 5,
    max: 110,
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
    backendNetwork: "sfr-france",
    quick: EU_QUICK,
    min: 5,
    max: 110,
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
    backendNetwork: "bouygues-france",
    quick: EU_QUICK,
    min: 5,
    max: 110,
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
    backendNetwork: "free-france",
    quick: EU_QUICK,
    min: 5,
    max: 110,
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
    backendNetwork: "canal-plus",
    deliveryMethod: "Direct subscription activation",
  }),
]

export { carrierSlugForPhone, localPhoneDigits } from "./catalog-index"
