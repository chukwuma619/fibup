import type { FiberHashAlgorithm, FiberInvoiceStatus } from "@workspace/fiber"
import type {
  Network,
  Product,
  ProviderName,
  TopupStatus,
} from "@workspace/providers"

import type { OrderStatus, ProviderStatus } from "./schema/index.ts"

export type PriceTick = {
  id: string
  coingeckoUsd: number
  coingeckoNgn: number
  binanceCkbUsdt: number
  impliedBinanceNgn: number
  fetchedAt: Date
  createdAt: Date
}

export type NewOrder = {
  product: Product
  network: Network
  recipient: string
  variationCode?: string
  amountNgn: number
  priceTickId: string
  provider: ProviderName
  quotedAt?: Date
  now?: Date
}

export type PublicOrder = {
  id: string
  status: OrderStatus
  product: Product
  network: Network
  recipient: string
  variationCode: string | null
  amountNgn: number
  feeNgn: number
  spread: number
  ngnPerCkb: number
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
  provider: ProviderName
  requestId: string | null
  providerStatus: ProviderStatus
  providerRef: string | null
  providerToken: string | null
  createdAt: Date
  updatedAt: Date
}

export type WorkerOrder = PublicOrder & {
  preimageCiphertext: Uint8Array | null
  preimageNonce: Uint8Array | null
  preimageTag: Uint8Array | null
  invoiceClaimedAt: Date | null
}

/** The provider fields the worker writes after `purchase` or `requery`. */
export type ProviderResult = {
  status: TopupStatus
  ref: string
  token?: string
}
