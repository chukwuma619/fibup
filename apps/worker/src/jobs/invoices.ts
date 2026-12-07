import {
  attachInvoice,
  claimCreatingInvoice,
  decryptOrderPreimage,
  storePreimage,
  type WorkerOrder,
} from "@workspace/db/worker"
import {
  FiberRpcError,
  newHoldInvoice,
  paymentHash,
  randomPreimage,
} from "@workspace/fiber"

import type { JobContext } from "../types.ts"

const CLAIM_BATCH = 20

export async function createInvoices(ctx: JobContext): Promise<void> {
  for (let count = 0; count < CLAIM_BATCH; count += 1) {
    const claimed = await claimCreatingInvoice(ctx.now)
    if (claimed === null) return
    try {
      const created = await createInvoice(ctx, claimed)
      if (created) ctx.result.invoicesCreated += 1
    } catch (error) {
      ctx.result.failures.push({
        orderId: claimed.id,
        message:
          error instanceof Error ? error.message : "invoice creation failed",
      })
    }
  }
}

async function createInvoice(
  ctx: JobContext,
  order: WorkerOrder
): Promise<boolean> {
  const preimage = await preimageFor(ctx, order)
  if (order.invoiceAddress !== null) return false
  const hash = order.paymentHash ?? paymentHash(preimage, order.hashAlgorithm)
  try {
    const created = await newHoldInvoice(ctx.fiber, {
      amountShannons: order.amountShannons,
      preimage,
      currency: ctx.currency,
      hashAlgorithm: order.hashAlgorithm,
      description: `Fibup ${order.product}`,
    })
    if (created.paymentHash !== hash) {
      throw new Error("node payment hash does not match the stored preimage")
    }
    const attached = await attachInvoice(order.id, {
      invoiceAddress: created.invoiceAddress,
      now: ctx.now,
    })
    return attached !== null
  } catch (error) {
    if (!invoiceExists(error)) throw error
    const existing = await ctx.fiber.getInvoice(hash)
    const attached = await attachInvoice(order.id, {
      invoiceAddress: existing.invoiceAddress,
      now: ctx.now,
    })
    return attached !== null
  }
}

async function preimageFor(
  ctx: JobContext,
  order: WorkerOrder
): Promise<Uint8Array> {
  const existing = decryptOrderPreimage(order, ctx.appSecret)
  if (existing !== null) return existing
  const algorithm =
    order.paymentHash === null ? ctx.hashAlgorithm : order.hashAlgorithm
  const preimage = randomPreimage()
  const stored = await storePreimage(order.id, {
    preimage,
    paymentHash: paymentHash(preimage, algorithm),
    hashAlgorithm: algorithm,
    appSecret: ctx.appSecret,
    now: ctx.now,
  })
  if (stored === null) {
    throw new Error("preimage was not stored")
  }
  order.paymentHash = stored.paymentHash
  order.hashAlgorithm = stored.hashAlgorithm
  order.preimageCiphertext = stored.preimageCiphertext
  order.preimageNonce = stored.preimageNonce
  order.preimageTag = stored.preimageTag
  return preimage
}

function invoiceExists(error: unknown): boolean {
  return error instanceof FiberRpcError && /already exists/i.test(error.message)
}
