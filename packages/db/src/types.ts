import type { FiberHashAlgorithm, FiberInvoiceStatus } from "@workspace/fiber"
import type {
  FiatCurrency,
  Network,
  Product,
  ProviderName,
  TopupStatus,
} from "@workspace/providers"

import type {
  DemoPayStatus,
  FiberAsset,
  OrderStatus,
  ProviderStatus,
} from "./schema/index.ts"

export type PriceTick = {
  id: string
  coingeckoUsd: number
  coingeckoNgn: number
  coingeckoGhs: number
  coingeckoKes: number
  coingeckoGbp: number
  coingeckoEur: number
  binanceCkbUsdt: number
  impliedBinanceNgn: number
  fetchedAt: Date
  createdAt: Date
}

export type NodeLiquidity = {
  asset: FiberAsset
  maxInboundShannons: bigint
  totalInboundShannons: bigint
  totalOutboundShannons: bigint
  readyChannels: number
  checkedAt: Date
  updatedAt: Date
}

export type NewOrder = {
  asset?: FiberAsset
  product: Product
  network: Network
  recipient: string
  variationCode?: string
  currency: FiatCurrency
  amount: number
  fee: number
  amountNgn: number
  priceTickId: string
  priceTick?: PriceTick
  provider: ProviderName
  userId?: string
  payRequestId?: string
  deliverAt?: Date
  quotedAt?: Date
  now?: Date
}

export type PublicOrder = {
  id: string
  userId: string | null
  payRequestId: string | null
  deliverAt: Date | null
  status: OrderStatus
  asset: FiberAsset
  product: Product
  network: Network
  recipient: string
  variationCode: string | null
  currency: FiatCurrency
  amount: number
  fee: number
  amountNgn: number
  feeNgn: number
  spread: number
  fiatPerCkb: number
  amountShannons: bigint
  priceTickId: string
  quotedAt: Date
  quoteExpiresAt: Date
  paymentHash: string | null
  hashAlgorithm: FiberHashAlgorithm
  revealedPreimage: string | null
  invoiceAddress: string | null
  fiberStatus: FiberInvoiceStatus | null
  receivedAt: Date | null
  holdDeadlineAt: Date | null
  demoPayStatus: DemoPayStatus
  demoPayRequestedAt: Date | null
  demoPayError: string | null
  demoDryRunFeeShannons: bigint | null
  demoDryRunHops: number | null
  provider: ProviderName
  requestId: string | null
  providerStatus: ProviderStatus
  providerRef: string | null
  providerToken: string | null
  nextCheckAt: Date | null
  attemptCount: number
  lastError: string | null
  createdAt: Date
  updatedAt: Date
}

export type WorkerOrder = PublicOrder & {
  preimageCiphertext: Uint8Array | null
  preimageNonce: Uint8Array | null
  preimageTag: Uint8Array | null
  invoiceClaimedAt: Date | null
}

export type SavedRecipient = {
  id: string
  userId: string
  label: string
  product: Product
  network: Network
  recipient: string
  variationCode: string | null
  currency: FiatCurrency
  defaultAmount: number | null
  createdAt: Date
  updatedAt: Date
}

export type NewSavedRecipient = {
  userId: string
  label: string
  product: Product
  network: Network
  recipient: string
  variationCode?: string
  currency: FiatCurrency
  defaultAmount?: number
  now?: Date
}

export type PayRequest = {
  id: string
  slug: string
  creatorUserId: string | null
  requesterName: string
  note: string | null
  product: Product
  network: Network
  recipient: string
  variationCode: string | null
  currency: FiatCurrency
  amount: number
  latestOrderId: string | null
  fulfilledAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export type NewPayRequest = {
  creatorUserId?: string
  requesterName: string
  note?: string
  product: Product
  network: Network
  recipient: string
  variationCode?: string
  currency: FiatCurrency
  amount: number
  now?: Date
}

/** The provider fields the worker writes after `purchase` or `requery`. */
export type ProviderResult = {
  status: TopupStatus
  ref: string
  token?: string
  nextCheckAt?: Date
}
