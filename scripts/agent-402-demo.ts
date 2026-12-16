import {
  FiberClient,
  hexToBytes,
  paymentHash,
  type FiberHashAlgorithm,
} from "@workspace/fiber"

const BASE_URL = (
  process.env.FIBUP_WEB_URL?.trim() || "http://localhost:3000"
).replace(/\/+$/, "")
const PRODUCT = process.env.AGENT_PRODUCT?.trim() || "airtime"
const NETWORK = process.env.AGENT_NETWORK?.trim() || "mtn"
const RECIPIENT = process.env.AGENT_RECIPIENT?.trim() || "08011111111"
const VARIATION = process.env.AGENT_VARIATION?.trim()
const CURRENCY = process.env.AGENT_CURRENCY?.trim() || "NGN"
const AMOUNT = Number(
  process.env.AGENT_AMOUNT?.trim() ||
    process.env.AGENT_AMOUNT_NGN?.trim() ||
    "500"
)
const INVOICE_WAIT_TIMEOUT_MS = 30_000
const BUYER_RPC =
  process.env.AGENT_FIBER_RPC_URL?.trim() ||
  process.env.DEMO_BUYER_FIBER_RPC_URL?.trim()

type ChallengePayload = {
  orderId: string
  status: string
  invoiceAddress: string | null
  paymentHash: string | null
  hashAlgorithm: FiberHashAlgorithm
  amountShannons: string
  amountCkb: string
  accessToken: string
  pollUrl: string
  receiptUrl: string
}

async function main(): Promise<void> {
  console.log(
    `1) Requesting top-up via HTTP 402 from ${BASE_URL}/api/402/topup`
  )
  const res = await fetch(`${BASE_URL}/api/402/topup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      product: PRODUCT,
      network: NETWORK,
      recipient: RECIPIENT,
      variationCode: VARIATION || undefined,
      amount: AMOUNT,
      currency: CURRENCY,
    }),
  })
  const payload = (await res.json()) as ChallengePayload & { error?: string }
  if (res.status !== 402) {
    throw new Error(
      `Expected HTTP 402, received ${res.status}: ${JSON.stringify(payload)}`
    )
  }

  console.log(`   HTTP ${res.status} Payment Required`)
  console.log(
    `   WWW-Authenticate: ${res.headers.get("www-authenticate") ?? "(pending invoice)"}`
  )
  console.log(`   Order ID: ${payload.orderId}`)
  console.log(
    `   Amount:   ${payload.amountCkb} CKB (${payload.amountShannons} shannons)`
  )

  let invoice = payload.invoiceAddress
  const invoiceDeadline = Date.now() + INVOICE_WAIT_TIMEOUT_MS
  while (!invoice) {
    if (Date.now() >= invoiceDeadline) {
      throw new Error("Timed out waiting for worker to mint Fiber hold invoice")
    }
    console.log("   Waiting 1s for worker to mint Fiber hold invoice…")
    await Bun.sleep(1000)
    const poll = await pollOrder(payload.orderId, payload.accessToken)
    if (
      poll.status === 404 ||
      poll.status === 409 ||
      poll.status === 410 ||
      poll.status >= 500
    ) {
      throw new Error(
        `Order ${payload.orderId} ended (${poll.status}) before invoice creation`
      )
    }
    invoice = poll.body.order?.invoiceAddress ?? null
  }
  console.log(`   Invoice:  ${invoice}`)

  if (BUYER_RPC) {
    const buyer = new FiberClient(BUYER_RPC)
    console.log(`\n2) Running send_payment dry_run against ${BUYER_RPC}`)
    try {
      const dryRun = await buyer.dryRunPayment(invoice)
      console.log(
        `   Dry-run fee: ${dryRun.feeShannons} shannons${dryRun.hopCount !== null ? `, hops: ${dryRun.hopCount}` : ""}`
      )
    } catch (error) {
      console.warn(
        `   Dry-run skipped: ${error instanceof Error ? error.message : "unknown error"}`
      )
    }
    console.log("3) Paying Fiber hold invoice…")
    const payment = await buyer.sendInvoicePayment(invoice)
    console.log(
      `   Payment status: ${payment.status}, paymentHash: ${payment.paymentHash}`
    )
  } else {
    console.log(
      `\n2) Pay this invoice from Fiber Studio (or set AGENT_FIBER_RPC_URL to pay automatically):\n   ${invoice}\n`
    )
  }

  console.log(
    "\n4) Polling GET /api/402/orders/:id until delivered or refunded…"
  )
  for (;;) {
    const poll = await pollOrder(payload.orderId, payload.accessToken)
    const order = poll.body.order
    if (!order) {
      throw new Error(`Unexpected poll response (${poll.status})`)
    }
    console.log(
      `   [HTTP ${poll.status}] order=${order.status} fiber=${order.fiberStatus ?? "-"} provider=${order.providerStatus}`
    )
    if (poll.status === 200) {
      if (!order.revealedPreimage || !order.paymentHash) {
        throw new Error("Order delivered without revealed preimage proof")
      }
      const computed = paymentHash(
        hexToBytes(order.revealedPreimage),
        order.hashAlgorithm
      )
      if (computed !== order.paymentHash) {
        throw new Error(
          `Preimage verification failed! ${computed} !== ${order.paymentHash}`
        )
      }
      console.log("\nSUCCESS — Top-up delivered and settled!")
      console.log(`   Provider Ref:      ${order.providerRef}`)
      if (order.providerToken) {
        console.log(`   Token:             ${order.providerToken}`)
      }
      console.log(`   Payment Hash:      ${order.paymentHash}`)
      console.log(`   Revealed Preimage: ${order.revealedPreimage}`)
      console.log(
        `   Local ${order.hashAlgorithm} proof: VERIFIED === paymentHash`
      )
      console.log(`   Web Receipt:       ${BASE_URL}${payload.receiptUrl}`)
      return
    }
    if (poll.status === 409 || poll.status === 410) {
      console.log(
        `\nTERMINATED (${poll.status}) — Hold invoice cancelled / refunded automatically.`
      )
      console.log(`   Web Receipt: ${BASE_URL}${payload.receiptUrl}`)
      return
    }
    if (poll.status === 422) {
      console.log(
        "\nCAPTURED — Fiber payment settled, and the provider failed afterward. Fibup owes a make-good from its float."
      )
      console.log(`   Web Receipt: ${BASE_URL}${payload.receiptUrl}`)
      return
    }
    await Bun.sleep(1500)
  }
}

async function pollOrder(orderId: string, token: string) {
  const res = await fetch(`${BASE_URL}/api/402/orders/${orderId}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as {
    order?: {
      status: string
      fiberStatus: string | null
      providerStatus: string
      invoiceAddress: string | null
      paymentHash: string | null
      hashAlgorithm: FiberHashAlgorithm
      revealedPreimage: string | null
      providerRef: string | null
      providerToken: string | null
    }
  }
  return { status: res.status, body }
}

await main()
