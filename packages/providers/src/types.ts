export const PRODUCTS = [
  "airtime",
  "data",
  "esim",
  "gift-card",
  "electricity",
  "tv",
] as const

export type Product = (typeof PRODUCTS)[number]

export const TELCO_NETWORKS = [
  "mtn",
  "airtel",
  "glo",
  "etisalat",
  "mtn-ghana",
  "telecel-ghana",
  "airteltigo-ghana",
  "safaricom",
  "airtel-kenya",
  "ee-uk",
  "o2-uk",
  "vodafone-uk",
  "three-uk",
  "orange-france",
  "sfr-france",
  "bouygues-france",
  "free-france",
] as const

export const ELECTRICITY_NETWORKS = [
  "ikeja-electric",
  "eko-electric",
  "kano-electric",
  "portharcourt-electric",
  "jos-electric",
  "ibadan-electric",
  "kaduna-electric",
  "abuja-electric",
  "enugu-electric",
  "benin-electric",
  "ecg-ghana",
  "kplc-kenya",
] as const

export const TV_NETWORKS = [
  "dstv",
  "gotv",
  "startimes",
  "showmax",
  "dstv-ghana",
  "dstv-kenya",
  "gotv-kenya",
  "sky-uk",
  "canal-plus",
] as const

export type MarketCountry = "ng" | "gh" | "ke" | "gb" | "fr"

export const ESIM_NETWORKS = [
  "nigeria-esim",
  "africa-esim",
  "global-esim",
  "europe-esim",
] as const

export const GIFT_CARD_NETWORKS = [
  "apple",
  "amazon",
  "steam",
  "playstation",
  "netflix",
  "spotify",
  "google-play",
  "uber",
  "jumia",
  "shoprite",
] as const

export const NETWORKS = [
  ...TELCO_NETWORKS,
  ...ELECTRICITY_NETWORKS,
  ...TV_NETWORKS,
  ...ESIM_NETWORKS,
  ...GIFT_CARD_NETWORKS,
] as const

export type Network = (typeof NETWORKS)[number]

/** Face currencies the shop can vend. CKB settlement is converted from these. */
export const FIAT_CURRENCIES = [
  "NGN",
  "GHS",
  "KES",
  "GBP",
  "EUR",
  "USD",
] as const

export type FiatCurrency = (typeof FIAT_CURRENCIES)[number]

export function isFiatCurrency(
  value: string | undefined | null
): value is FiatCurrency {
  return (
    value !== undefined &&
    value !== null &&
    (FIAT_CURRENCIES as readonly string[]).includes(value)
  )
}

export const PROVIDER_NAMES = ["mock"] as const

export type ProviderName = (typeof PROVIDER_NAMES)[number]

export const TOPUP_STATUSES = ["delivered", "pending", "failed"] as const

export type TopupStatus = (typeof TOPUP_STATUSES)[number]

/** Dummy phones, meters, and smartcards for Fibup's simulated fulfillment. */
export const SANDBOX_SUCCESS_PHONE = "08011111111"
export const SANDBOX_PENDING_PHONE = "201000000000"
export const SANDBOX_TIMEOUT_PHONE = "300000000000"
export const SANDBOX_NO_RESPONSE_PHONE = "400000000000"
export const SANDBOX_UNEXPECTED_PHONE = "500000000000"
export const SANDBOX_PREPAID_METER = "1111111111111"
export const SANDBOX_POSTPAID_METER = "1010101010101"
export const SANDBOX_SMARTCARD = "1212121212"

export type TopupRequest = {
  product: Product
  network: Network
  recipient: string
  /** Face amount in `currency`, the units the operator receives. */
  amount: number
  currency: FiatCurrency
  variationCode?: string
  requestId: string
}

export type TopupResult = {
  status: TopupStatus
  requestId: string
  ref: string
  /**
   * Delivery artifact. Meter token, TV confirmation, eSIM activation code,
   * or gift-card voucher. Absent for airtime and data.
   */
  token?: string
}

export type VerifyRecipientRequest = {
  product: "electricity" | "tv"
  network: Network
  recipient: string
  variationCode?: string
  country?: string
}

export type VerifyRecipientResult = {
  valid: boolean
  customerName?: string
  address?: string
  meterType?: string
  currentBouquet?: string
  message?: string
}

export interface Provider {
  readonly name: ProviderName
  purchase(request: TopupRequest): Promise<TopupResult>
  requery(requestId: string): Promise<TopupResult>
  verifyRecipient?(
    request: VerifyRecipientRequest
  ): Promise<VerifyRecipientResult>
}

export function isProduct(value: string): value is Product {
  return (PRODUCTS as readonly string[]).includes(value)
}

export function isNetwork(value: string): value is Network {
  return (NETWORKS as readonly string[]).includes(value)
}

export function isNetworkForProduct(
  product: Product,
  network: Network
): boolean {
  switch (product) {
    case "airtime":
    case "data":
      return (TELCO_NETWORKS as readonly string[]).includes(network)
    case "electricity":
      return (ELECTRICITY_NETWORKS as readonly string[]).includes(network)
    case "tv":
      return (TV_NETWORKS as readonly string[]).includes(network)
    case "esim":
      return (ESIM_NETWORKS as readonly string[]).includes(network)
    case "gift-card":
      return (GIFT_CARD_NETWORKS as readonly string[]).includes(network)
    default: {
      const exhaustive: never = product
      throw new Error(`unsupported product: ${String(exhaustive)}`)
    }
  }
}
