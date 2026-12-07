import type { FiberHashAlgorithm, FiberInvoiceStatus } from "@workspace/fiber"
import type { Network, Product } from "@workspace/providers"

import type { OrderStatus, ProviderStatus, TopupProvider } from "../schema.ts"

export type PriceTick = {
  id: string
  coingeckoUsd: number
  coingeckoNgn: number
  binanceCkbUsdt: number
  impliedBinanceNgn: number
  fetchedAt: Date
  createdAt: Date
}

export type NewPriceTick = {
  coingeckoUsd: number
  coingeckoNgn: number
  binanceCkbUsdt: number
  impliedBinanceNgn: number
  fetchedAt: Date
}

export type NewOrder = {
  product: Product
  network: Network
  recipient: string
  variationCode?: string
  amountNgn: number
  feeNgn: number
  spread: number
  ngnPerCkb: number
  amountShannons: bigint
  priceTickId: string
  quotedAt: Date
  quoteExpiresAt: Date
  provider: TopupProvider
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
  provider: TopupProvider
  requestId: string | null
  providerStatus: ProviderStatus
  providerRef: string | null
  createdAt: Date
  updatedAt: Date
}

export type WorkerOrder = PublicOrder & {
  preimageCiphertext: Uint8Array | null
  preimageNonce: Uint8Array | null
  preimageTag: Uint8Array | null
  invoiceClaimedAt: Date | null
}

export type ProviderUpdate =
  | { kind: "delivered"; ref: string }
  | { kind: "pending"; ref: string }
  | { kind: "failed"; ref: string }
