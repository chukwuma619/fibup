import { readOrder } from "@workspace/db/web"

import { exactFaceFee } from "@/lib/markets"
import { getOrderEventHub } from "@/lib/order-stream"
import {
  NO_STORE_HEADERS,
  errorResponse,
  placeTopupOrder,
  readJsonObject,
} from "@/lib/orders-api"
import { serializeOrder } from "@/lib/serialize"

export const dynamic = "force-dynamic"

const INVOICE_WAIT_MS = 4_000

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readJsonObject(request)
    const created = await placeTopupOrder({
      product: String(body.product ?? ""),
      network: String(body.network ?? ""),
      recipient: String(body.recipient ?? ""),
      variationCode:
        typeof body.variationCode === "string" ? body.variationCode : undefined,
      amount: Number(body.amount),
      currency: String(body.currency ?? ""),
      deliverInMinutes:
        body.deliverInMinutes !== undefined && body.deliverInMinutes !== null
          ? Number(body.deliverInMinutes)
          : undefined,
    })

    let current = created.order
    const deadline = Date.now() + INVOICE_WAIT_MS
    const hub = getOrderEventHub()
    while (
      current.invoiceAddress === null &&
      !request.signal.aborted &&
      current.status !== "expired" &&
      current.status !== "refunded" &&
      Date.now() < deadline
    ) {
      await hub.waitForEvent(
        current.id,
        Math.min(500, Math.max(50, deadline - Date.now()))
      )
      if (request.signal.aborted) break
      const latest = await readOrder(current.id, created.capabilityToken)
      if (latest !== null) current = latest
    }

    const serialized = serializeOrder(current)
    const tokenParam = encodeURIComponent(created.capabilityToken)
    const headers = new Headers({
      ...NO_STORE_HEADERS,
      "X-Order-Id": serialized.id,
    })
    if (serialized.invoiceAddress !== null) {
      const fiberNetwork = serialized.invoiceAddress
        .toLowerCase()
        .startsWith("fibb")
        ? "mainnet"
        : "testnet"
      headers.set(
        "WWW-Authenticate",
        `Fiber invoice="${serialized.invoiceAddress}", amount="${serialized.amountShannons}", asset="CKB", network="${fiberNetwork}", order="${serialized.id}"`
      )
    }

    return Response.json(
      {
        error: "payment_required",
        message:
          "Pay the Fiber hold invoice. Funds stay held in flight until top-up delivery is confirmed and auto-refund on failure.",
        orderId: serialized.id,
        status: serialized.status,
        invoiceAddress: serialized.invoiceAddress,
        paymentHash: serialized.paymentHash,
        hashAlgorithm: serialized.hashAlgorithm,
        amountShannons: serialized.amountShannons,
        amountCkb: serialized.amountCkb,
        currency: serialized.currency,
        amount: serialized.amount,
        fee:
          serialized.currency === "NGN"
            ? serialized.feeNgn
            : exactFaceFee(serialized.amount, serialized.spread),
        amountNgn: serialized.amountNgn,
        feeNgn: serialized.feeNgn,
        quoteExpiresAt: serialized.quoteExpiresAt,
        accessToken: created.capabilityToken,
        pollUrl: `/api/402/orders/${serialized.id}`,
        streamUrl: `/api/orders/${serialized.id}/stream?token=${tokenParam}`,
        receiptUrl: `/orders/${serialized.id}?token=${tokenParam}`,
      },
      { status: 402, headers }
    )
  } catch (error) {
    return errorResponse(error)
  }
}
