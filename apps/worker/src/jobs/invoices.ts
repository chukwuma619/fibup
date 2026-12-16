import {
  attachInvoice,
  claimCreatingInvoices,
  decryptOrderPreimage,
  recordFiberStatus,
  recordOrderError,
  releaseInvoiceClaim,
  sealUnpaidOrder,
  storePreimage,
  type WorkerOrder,
} from "@workspace/db/worker"
import {
  FiberRpcError,
  newHoldInvoice,
  paymentHash,
  randomPreimage,
} from "@workspace/fiber"

import { INVOICE_RETRY_MS } from "../lib/backoff.ts"
import { receivedDeadline } from "../lib/hold-window.ts"
import { runWithConcurrency, type JobContext } from "../types.ts"

const CLAIM_BATCH = 20

export async function createInvoices(ctx: JobContext): Promise<void> {
  const claimed = await claimCreatingInvoices(ctx.now, CLAIM_BATCH)
  await runWithConcurrency(claimed, ctx.concurrency, async (order) => {
    ctx.seenOrderIds.add(order.id)
    try {
      const created = await createInvoice(ctx, order)
      if (created) ctx.result.invoicesCreated += 1
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "invoice creation failed"
      try {
        await releaseInvoiceClaim(order.id, {
          error: message,
          nextCheckAt: new Date(ctx.now.getTime() + INVOICE_RETRY_MS),
          now: ctx.now,
          claimedAt: order.invoiceClaimedAt ?? undefined,
        })
      } catch {
        // Non-fatal: stale claim expires automatically after CLAIM_STALE_MS.
      }
      ctx.result.failures.push({
        orderId: order.id,
        message,
      })
    }
  })
}

async function createInvoice(
  ctx: JobContext,
  order: WorkerOrder
): Promise<boolean> {
  const preimage = await preimageFor(ctx, order)
  try {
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
      if (
        existing.paymentHash !== hash ||
        existing.amountShannons !== order.amountShannons ||
        existing.currency !== ctx.currency
      ) {
        throw new Error(
          "existing node invoice does not match order hash, amount, or currency",
          { cause: error }
        )
      }
      if (existing.status === "Paid") {
        await recordOrderError(order.id, {
          error: "existing node invoice is already Paid",
          now: ctx.now,
        })
        throw new Error("existing node invoice is already Paid", {
          cause: error,
        })
      }
      const attached = await attachInvoice(order.id, {
        invoiceAddress: existing.invoiceAddress,
        now: ctx.now,
      })
      if (attached === null) return false
      if (existing.status === "Received") {
        await recordFiberStatus(attached.id, {
          status: "Received",
          holdDeadlineAt: receivedDeadline(
            attached.deliverAt,
            ctx.now,
            ctx.holdWindowMs
          ),
          now: ctx.now,
        })
      } else if (
        existing.status === "Cancelled" ||
        existing.status === "Expired"
      ) {
        await recordFiberStatus(attached.id, {
          status: existing.status,
          now: ctx.now,
        })
        await sealUnpaidOrder(attached.id, ctx.now)
        return false
      }
      return true
    }
  } finally {
    preimage.fill(0)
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
  return (
    error instanceof FiberRpcError &&
    /already exists|duplicated invoice/i.test(error.message)
  )
}
