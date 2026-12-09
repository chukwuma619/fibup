import {
  SANDBOX_PENDING_PHONE,
  SANDBOX_POSTPAID_METER,
  SANDBOX_PREPAID_METER,
  SANDBOX_SMARTCARD,
  SANDBOX_SUCCESS_PHONE,
  SANDBOX_TIMEOUT_PHONE,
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
}

export type VariationOption = {
  code: string
  label: string
  amountNgn?: number
}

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
    description: "Instant mobile recharge across Nigerian GSM networks",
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
    maxAmountNgn: 500_000,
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
] as const

const TELCO_OPTIONS: readonly OperatorOption[] = [
  { id: "mtn", label: "MTN Nigeria", shortLabel: "MTN" },
  { id: "airtel", label: "Airtel Nigeria", shortLabel: "Airtel" },
  { id: "glo", label: "Glo Mobile", shortLabel: "Glo" },
  { id: "etisalat", label: "9mobile", shortLabel: "9mobile" },
]

const ELECTRICITY_OPTIONS: readonly OperatorOption[] = [
  {
    id: "ikeja-electric",
    label: "Ikeja Electric (IKEDC)",
    shortLabel: "Ikeja",
  },
  { id: "eko-electric", label: "Eko Electric (EKEDC)", shortLabel: "Eko" },
  { id: "abuja-electric", label: "Abuja Electric (AEDC)", shortLabel: "Abuja" },
  {
    id: "ibadan-electric",
    label: "Ibadan Electric (IBEDC)",
    shortLabel: "Ibadan",
  },
  { id: "enugu-electric", label: "Enugu Electric (EEDC)", shortLabel: "Enugu" },
  {
    id: "portharcourt-electric",
    label: "Port Harcourt (PHED)",
    shortLabel: "PHED",
  },
  { id: "kano-electric", label: "Kano Electric (KEDCO)", shortLabel: "Kano" },
  {
    id: "kaduna-electric",
    label: "Kaduna Electric (KAEDCO)",
    shortLabel: "Kaduna",
  },
  { id: "jos-electric", label: "Jos Electric (JED)", shortLabel: "Jos" },
  { id: "benin-electric", label: "Benin Electric (BEDC)", shortLabel: "Benin" },
]

const TV_OPTIONS: readonly OperatorOption[] = [
  { id: "dstv", label: "DStv", shortLabel: "DStv" },
  { id: "gotv", label: "GOtv", shortLabel: "GOtv" },
  { id: "startimes", label: "StarTimes", shortLabel: "StarTimes" },
  { id: "showmax", label: "Showmax", shortLabel: "Showmax" },
]

export const OPERATORS_BY_PRODUCT: Record<Product, readonly OperatorOption[]> =
  {
    airtime: TELCO_OPTIONS,
    data: TELCO_OPTIONS,
    electricity: ELECTRICITY_OPTIONS,
    tv: TV_OPTIONS,
  }

export const DATA_VARIATIONS: Record<string, readonly VariationOption[]> = {
  mtn: [
    { code: "mtn-10mb-100", label: "100MB Daily — ₦100", amountNgn: 100 },
    { code: "mtn-20hrs-1000", label: "1.5GB 30-Day — ₦1,000", amountNgn: 1000 },
    { code: "mtn-3gb-1500", label: "3GB 30-Day — ₦1,500", amountNgn: 1500 },
    { code: "mtn-data-3000", label: "10GB Monthly — ₦3,000", amountNgn: 3000 },
  ],
  airtel: [
    { code: "airt-500", label: "750MB 14-Day — ₦500", amountNgn: 500 },
    { code: "airt-1000", label: "1.5GB 30-Day — ₦1,000", amountNgn: 1000 },
    { code: "airt-1500", label: "3GB 30-Day — ₦1,500", amountNgn: 1500 },
    { code: "airt-3000", label: "10GB Monthly — ₦3,000", amountNgn: 3000 },
  ],
  glo: [
    { code: "glo500", label: "1.35GB 14-Day — ₦500", amountNgn: 500 },
    { code: "glo1000", label: "2.9GB 30-Day — ₦1,000", amountNgn: 1000 },
    { code: "glo2000", label: "5.8GB 30-Day — ₦2,000", amountNgn: 2000 },
  ],
  etisalat: [
    { code: "eti-500", label: "650MB 14-Day — ₦500", amountNgn: 500 },
    { code: "eti-1000", label: "1.5GB 30-Day — ₦1,000", amountNgn: 1000 },
    { code: "eti-2000", label: "4.5GB 30-Day — ₦2,000", amountNgn: 2000 },
  ],
}

export const ELECTRICITY_VARIATIONS: readonly VariationOption[] = [
  { code: "prepaid", label: "Prepaid Meter (20-digit token)" },
  { code: "postpaid", label: "Postpaid Bill" },
]

export const TV_VARIATIONS: Record<string, readonly VariationOption[]> = {
  dstv: [
    { code: "dstv-padi", label: "DStv Padi — ₦3,600", amountNgn: 3600 },
    { code: "dstv-yanga", label: "DStv Yanga — ₦5,100", amountNgn: 5100 },
    { code: "dstv-confam", label: "DStv Confam — ₦9,300", amountNgn: 9300 },
    { code: "dstv79", label: "DStv Compact — ₦15,700", amountNgn: 15700 },
  ],
  gotv: [
    { code: "gotv-smallie", label: "GOtv Smallie — ₦1,575", amountNgn: 1575 },
    { code: "gotv-jinja", label: "GOtv Jinja — ₦3,300", amountNgn: 3300 },
    { code: "gotv-jolli", label: "GOtv Jolli — ₦4,850", amountNgn: 4850 },
    { code: "gotv-max", label: "GOtv Max — ₦7,200", amountNgn: 7200 },
  ],
  startimes: [
    { code: "nova", label: "StarTimes Nova — ₦1,700", amountNgn: 1700 },
    { code: "basic", label: "StarTimes Basic — ₦3,300", amountNgn: 3300 },
    { code: "smart", label: "StarTimes Smart — ₦4,200", amountNgn: 4200 },
  ],
  showmax: [
    { code: "full", label: "Showmax Pro Mobile — ₦3,200", amountNgn: 3200 },
    {
      code: "mobile_only",
      label: "Showmax Entertainment — ₦1,600",
      amountNgn: 1600,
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
    badge: "Deadline Refund",
    description: "Stays pending until hold deadline, then auto-cancels",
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
