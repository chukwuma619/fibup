import { readOrder } from "@workspace/db/web"

import { getOrderEventHub } from "@/lib/order-stream"
import { errorResponse, placeTopupOrder } from "@/lib/orders-api"
import { serializeOrder } from "@/lib/serialize"

export const dynamic = "force-dynamic"

const INVOICE_WAIT_MS = 4_000

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json()) as Record<string, unknown>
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
    while (current.invoiceAddress === null && Date.now() < deadline) {
      await hub.waitForEvent(
        current.id,
        Math.min(500, Math.max(50, deadline - Date.now()))
      )
      const latest = await readOrder(current.id, created.capabilityToken)
      if (latest !== null) current = latest
    }

    const serialized = serializeOrder(current)
    const tokenParam = encodeURIComponent(created.capabilityToken)
    const headers = new Headers({
      "Cache-Control": "no-store",
      "X-Order-Id": serialized.id,
    })
    if (serialized.invoiceAddress !== null) {
      const fiberNetwork =
        process.env.FIBER_CURRENCY === "Fibb" ? "mainnet" : "testnet"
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
