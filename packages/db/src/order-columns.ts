import { orders } from "./schema/index.ts"

/**
 * Columns the website may read. The preimage stays on the worker login.
 * `packages/db/src/ensure-db-roles.ts` grants SELECT on exactly these columns.
 */
export const publicOrderColumns = {
  id: orders.id,
  capabilityTokenHash: orders.capabilityTokenHash,
  userId: orders.userId,
  payRequestId: orders.payRequestId,
  deliverAt: orders.deliverAt,
  status: orders.status,
  asset: orders.asset,
  product: orders.product,
  network: orders.network,
  recipient: orders.recipient,
  variationCode: orders.variationCode,
  currency: orders.currency,
  amount: orders.amount,
  fee: orders.fee,
  amountNgn: orders.amountNgn,
  feeNgn: orders.feeNgn,
  spread: orders.spread,
  fiatPerCkb: orders.fiatPerCkb,
  amountShannons: orders.amountShannons,
  priceTickId: orders.priceTickId,
  quotedAt: orders.quotedAt,
  quoteExpiresAt: orders.quoteExpiresAt,
  paymentHash: orders.paymentHash,
  hashAlgorithm: orders.hashAlgorithm,
  revealedPreimage: orders.revealedPreimage,
  invoiceAddress: orders.invoiceAddress,
  fiberStatus: orders.fiberStatus,
  receivedAt: orders.receivedAt,
  holdDeadlineAt: orders.holdDeadlineAt,
  demoPayStatus: orders.demoPayStatus,
  demoPayRequestedAt: orders.demoPayRequestedAt,
  demoPayError: orders.demoPayError,
  demoDryRunFeeShannons: orders.demoDryRunFeeShannons,
  demoDryRunHops: orders.demoDryRunHops,
  provider: orders.provider,
  requestId: orders.requestId,
  providerStatus: orders.providerStatus,
  providerRef: orders.providerRef,
  providerToken: orders.providerToken,
  nextCheckAt: orders.nextCheckAt,
  attemptCount: orders.attemptCount,
  lastError: orders.lastError,
  createdAt: orders.createdAt,
  updatedAt: orders.updatedAt,
}

/** Columns a new checkout row may set. Status and Fiber fields stay at their defaults. */
export const webOrderInsertColumns = [
  orders.capabilityTokenHash,
  orders.userId,
  orders.payRequestId,
  orders.deliverAt,
  orders.asset,
  orders.product,
  orders.network,
  orders.recipient,
  orders.variationCode,
  orders.currency,
  orders.amount,
  orders.fee,
  orders.amountNgn,
  orders.feeNgn,
  orders.spread,
  orders.fiatPerCkb,
  orders.amountShannons,
  orders.priceTickId,
  orders.quotedAt,
  orders.quoteExpiresAt,
  orders.provider,
  orders.createdAt,
  orders.updatedAt,
] as const

/** Columns checkout may change after the row exists. */
export const webOrderUpdateColumns = [
  orders.userId,
  orders.demoPayStatus,
  orders.demoPayRequestedAt,
  orders.demoPayError,
  orders.updatedAt,
] as const

const SECRET_ORDER_COLUMNS = [
  "preimage_ciphertext",
  "preimage_nonce",
  "preimage_tag",
  "invoice_claimed_at",
] as const

export function orderColumnName(column: { name: string }): string {
  if (!/^[a-z0-9_]+$/.test(column.name)) {
    throw new Error(`unexpected order column name: ${column.name}`)
  }
  return column.name
}

export function assertWebOrderGrants(): void {
  const readable = new Set(
    Object.values(publicOrderColumns).map((column) => column.name)
  )
  const updatable = new Set(webOrderUpdateColumns.map((column) => column.name))
  const writable = new Set([
    ...webOrderInsertColumns.map((column) => column.name),
    ...updatable,
  ])
  for (const secret of SECRET_ORDER_COLUMNS) {
    if (readable.has(secret) || writable.has(secret)) {
      throw new Error(`web order access includes secret column ${secret}`)
    }
  }
  for (const denied of [
    "status",
    "fiber_status",
    "invoice_address",
    "payment_hash",
    "revealed_preimage",
    "provider_status",
    "provider_ref",
    "provider_token",
    "request_id",
  ]) {
    if (writable.has(denied)) {
      throw new Error(`web order writes include ${denied}`)
    }
  }
  for (const insertOnly of [
    "capability_token_hash",
    "amount_shannons",
    "quote_expires_at",
    "amount_ngn",
    "fee_ngn",
    "fiat_per_ckb",
    "price_tick_id",
  ]) {
    if (updatable.has(insertOnly)) {
      throw new Error(`web order updates include insert-only ${insertOnly}`)
    }
  }
}
