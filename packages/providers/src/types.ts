export const PRODUCTS = ["airtime", "data"] as const

export type Product = (typeof PRODUCTS)[number]

export const NETWORKS = ["mtn", "airtel", "glo", "etisalat"] as const

export type Network = (typeof NETWORKS)[number]

export const PROVIDER_NAMES = ["vtpass", "mock"] as const

export type ProviderName = (typeof PROVIDER_NAMES)[number]

export const TOPUP_STATUSES = ["delivered", "pending", "failed"] as const

export type TopupStatus = (typeof TOPUP_STATUSES)[number]

/** VTpass sandbox phones. Any other number is a failed top-up. */
export const SANDBOX_SUCCESS_PHONE = "08011111111"
export const SANDBOX_PENDING_PHONE = "201000000000"
export const SANDBOX_TIMEOUT_PHONE = "300000000000"
export const SANDBOX_NO_RESPONSE_PHONE = "400000000000"
export const SANDBOX_UNEXPECTED_PHONE = "500000000000"

export type TopupRequest = {
  product: Product
  network: Network
  recipient: string
  amountNgn: number
  variationCode?: string
  requestId: string
}

export type TopupResult = {
  status: TopupStatus
  requestId: string
  ref: string
  /** Meter token or bill confirmation. Absent for airtime and data. */
  token?: string
}

export interface Provider {
  readonly name: ProviderName
  purchase(request: TopupRequest): Promise<TopupResult>
  requery(requestId: string): Promise<TopupResult>
}

export function isProduct(value: string): value is Product {
  switch (value) {
    case "airtime":
    case "data":
      return true
    default:
      return false
  }
}

export function isNetwork(value: string): value is Network {
  switch (value) {
    case "mtn":
    case "airtel":
    case "glo":
    case "etisalat":
      return true
    default:
      return false
  }
}
