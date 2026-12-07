import { chmodSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import {
  FiberClient,
  FiberRpcError,
  FINAL_EXPIRY_DELTA_MS,
  INVOICE_EXPIRY_SECONDS,
  hexToBytes,
  isHash256,
  newHoldInvoice,
  paymentHash,
  randomPreimage,
  toFiberHex,
  bytesToHex,
} from "@workspace/fiber"
import type {
  FiberCurrency,
  FiberHashAlgorithm,
  FiberHex,
  FiberInvoiceStatus,
  GetInvoiceResult,
} from "@workspace/fiber"

const STATE_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  ".hold-spike-state.json"
)
const POLL_INTERVAL_MS = 2_000
const SETTLE_CONFIRM_MS = 120_000

type SpikeCommand = "create" | "status" | "wait" | "settle" | "cancel"

type SpikeState = {
  paymentHash: FiberHex
  paymentPreimage: FiberHex
  hashAlgorithm: FiberHashAlgorithm
  invoiceAddress: string
  createdAt: string
}

async function main(): Promise<void> {
  const command = readCommand(process.argv[2])
  switch (command) {
    case "create":
      await create()
      return
    case "status":
      await status()
      return
    case "wait":
      await wait()
      return
    case "settle":
      await settle()
      return
    case "cancel":
      await cancel()
      return
    default: {
      const exhaustive: never = command
      throw new Error(`Unknown command: ${String(exhaustive)}`)
    }
  }
}

async function create(): Promise<void> {
  const client = newClient()
  const info = readNodeInfo(await client.nodeInfo())
  console.log(
    `node_info version=${info.version} commit_hash=${info.commit_hash}`
  )

  const hashAlgorithm = readHashAlgorithm()
  const currency = readCurrency()
  const amountShannons = readAmount()
  const preimage = randomPreimage()
  const paymentHashHex = paymentHash(preimage, hashAlgorithm)
  const createdAt = new Date().toISOString()
  const invoice = await newHoldInvoice(client, {
    amountShannons,
    currency,
    description: "Fibup hold-spike",
    paymentHash: paymentHashHex,
    hashAlgorithm,
    expirySeconds: INVOICE_EXPIRY_SECONDS,
    finalExpiryDeltaMs: FINAL_EXPIRY_DELTA_MS,
  })

  const state: SpikeState = {
    paymentHash: paymentHashHex,
    paymentPreimage: bytesToHex(preimage),
    hashAlgorithm,
    invoiceAddress: invoice.invoice_address,
    createdAt,
  }
  writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`, {
    mode: 0o600,
  })
  chmodSync(STATE_PATH, 0o600)

  console.log(`invoice_address=${invoice.invoice_address}`)
  console.log(`payment_hash=${paymentHashHex}`)
  console.log(`hash_algorithm=${hashAlgorithm}`)
  console.log(
    `amount_shannons=${amountShannons} (${toFiberHex(amountShannons)})`
  )
  console.log(
    `expiry_seconds=${INVOICE_EXPIRY_SECONDS} (${toFiberHex(INVOICE_EXPIRY_SECONDS)})`
  )
  console.log(
    `final_expiry_delta_ms=${FINAL_EXPIRY_DELTA_MS} (${toFiberHex(FINAL_EXPIRY_DELTA_MS)})`
  )
  console.log(`created_at=${createdAt}`)
  console.log(`state=${STATE_PATH}`)
  console.log(
    "Pay invoice_address from Fiber Studio and leave the payment screen open. The wallet should show Inflight until settle or cancel."
  )
}

async function status(): Promise<void> {
  const state = readState()
  const invoice = await newClient().getInvoice({
    payment_hash: state.paymentHash,
  })
  logInvoice(state, invoice)
}

async function wait(): Promise<void> {
  const state = readState()
  const invoice = await pollInvoice(state, [
    "Received",
    "Paid",
    "Expired",
    "Cancelled",
  ])
  logInvoice(state, invoice)
  if (invoice.status === "Paid") {
    throw new Error(
      "Invoice is already Paid. Create a new hold invoice before the next run."
    )
  }
  if (invoice.status !== "Received") {
    throw new Error(
      `Hold did not reach Received (status=${invoice.status}). Do not settle.`
    )
  }
  const heldFor = formatElapsed(state.createdAt)
  console.log(
    `Payment is held (Received) after ${heldFor}. Studio should show Inflight. Next: bun scripts/hold-spike.ts settle  or  bun scripts/hold-spike.ts cancel`
  )
}

async function settle(): Promise<void> {
  const state = readState()
  const client = newClient()
  const current = await client.getInvoice({ payment_hash: state.paymentHash })
  logInvoice(state, current)
  if (current.status !== "Received") {
    throw new Error(
      `settle requires status Received (current=${current.status})`
    )
  }

  const preimage = hexToBytes(state.paymentPreimage)
  const localHash = paymentHash(preimage, state.hashAlgorithm)
  if (localHash.toLowerCase() !== state.paymentHash.toLowerCase()) {
    throw new Error(
      "Saved preimage does not hash to the saved payment_hash. Refusing to settle."
    )
  }

  try {
    await client.settleInvoice({
      payment_hash: state.paymentHash,
      payment_preimage: state.paymentPreimage,
    })
  } catch (error) {
    if (isHashMismatch(error)) {
      const next =
        state.hashAlgorithm === "ckb_hash"
          ? "Re-run create with FIBER_HASH_ALGORITHM=sha256, pay that new invoice, then wait and settle."
          : "sha256 was also rejected. Stop and report the node error. Do not send the preimage any other way."
      throw new Error(
        `settle_invoice rejected the preimage (${error.message}). hash_algorithm=${state.hashAlgorithm} was not accepted. ${next}`,
        { cause: error }
      )
    }
    throw error
  }

  const paid = await pollInvoice(state, ["Paid"], {
    timeoutMs: SETTLE_CONFIRM_MS,
    failOn: ["Expired", "Cancelled", "Open"],
  })
  logInvoice(state, paid)
  const matches = localHash.toLowerCase() === state.paymentHash.toLowerCase()
  console.log(`payment_preimage=${state.paymentPreimage}`)
  console.log(
    `hash(preimage) == payment_hash ${matches} (${state.hashAlgorithm})`
  )
  console.log(`Held for about ${formatElapsed(state.createdAt)} before Paid.`)
}

async function cancel(): Promise<void> {
  const state = readState()
  const client = newClient()
  const current = await client.getInvoice({ payment_hash: state.paymentHash })
  logInvoice(state, current)
  if (current.status !== "Open" && current.status !== "Received") {
    throw new Error(
      `cancel requires status Open or Received (current=${current.status})`
    )
  }

  const cancelled = await client.cancelInvoice({
    payment_hash: state.paymentHash,
  })
  logInvoice(state, cancelled)
  if (cancelled.status !== "Cancelled") {
    const confirmed = await client.getInvoice({
      payment_hash: state.paymentHash,
    })
    logInvoice(state, confirmed)
    if (confirmed.status !== "Cancelled") {
      throw new Error(
        `cancel_invoice did not confirm Cancelled (status=${confirmed.status})`
      )
    }
  }
  console.log(
    `Invoice cancelled after ${formatElapsed(state.createdAt)}. Studio should show a failed payment and an unchanged balance. Preimage was not sent to the node.`
  )
}

function newClient(): FiberClient {
  return new FiberClient(process.env.FIBER_RPC_URL ?? "http://127.0.0.1:8227")
}

function readCommand(value: string | undefined): SpikeCommand {
  switch (value) {
    case "create":
    case "status":
    case "wait":
    case "settle":
    case "cancel":
      return value
    default:
      throw new Error(
        "Usage: bun scripts/hold-spike.ts <create|status|wait|settle|cancel>"
      )
  }
}

function readCurrency(): FiberCurrency {
  const value = process.env.FIBER_CURRENCY ?? "Fibt"
  switch (value) {
    case "Fibb":
    case "Fibt":
    case "Fibd":
      return value
    default:
      throw new Error(
        `FIBER_CURRENCY must be Fibb, Fibt, or Fibd (got ${value})`
      )
  }
}

function readHashAlgorithm(): FiberHashAlgorithm {
  const value = process.env.FIBER_HASH_ALGORITHM ?? "ckb_hash"
  switch (value) {
    case "ckb_hash":
    case "sha256":
      return value
    default:
      throw new Error(
        `FIBER_HASH_ALGORITHM must be ckb_hash or sha256 (got ${value})`
      )
  }
}

function readAmount(): bigint {
  const raw = process.env.FIBER_SPIKE_AMOUNT_SHANNONS ?? "100000000"
  if (!/^\d+$/.test(raw) || raw === "0") {
    throw new Error(
      "FIBER_SPIKE_AMOUNT_SHANNONS must be a positive integer (got " + raw + ")"
    )
  }
  return BigInt(raw)
}

function readNodeInfo(value: unknown): {
  version: string
  commit_hash: string
} {
  if (!isRecord(value)) {
    throw new Error("node_info response was not an object")
  }
  const { version, commit_hash: commitHash } = value
  if (typeof version !== "string" || typeof commitHash !== "string") {
    throw new Error("node_info response missing version or commit_hash")
  }
  return { version, commit_hash: commitHash }
}

function readState(): SpikeState {
  let text: string
  try {
    text = readFileSync(STATE_PATH, "utf8")
  } catch {
    throw new Error(
      `No spike state at ${STATE_PATH}. Run: bun scripts/hold-spike.ts create`
    )
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(text) as unknown
  } catch {
    throw new Error(`Spike state at ${STATE_PATH} is not valid JSON`)
  }
  if (!isRecord(parsed)) {
    throw new Error(`Spike state at ${STATE_PATH} is invalid`)
  }

  const paymentHash = parsed.paymentHash
  const paymentPreimage = parsed.paymentPreimage
  const hashAlgorithm = parsed.hashAlgorithm
  const invoiceAddress = parsed.invoiceAddress
  const createdAt = parsed.createdAt
  if (
    typeof paymentHash !== "string" ||
    !isHash256(paymentHash) ||
    typeof paymentPreimage !== "string" ||
    !isHash256(paymentPreimage) ||
    (hashAlgorithm !== "ckb_hash" && hashAlgorithm !== "sha256") ||
    typeof invoiceAddress !== "string" ||
    invoiceAddress.length === 0 ||
    typeof createdAt !== "string"
  ) {
    throw new Error(`Spike state at ${STATE_PATH} is invalid`)
  }

  return {
    paymentHash,
    paymentPreimage,
    hashAlgorithm,
    invoiceAddress,
    createdAt,
  }
}

async function pollInvoice(
  state: SpikeState,
  accept: FiberInvoiceStatus[],
  options: { timeoutMs?: number; failOn?: FiberInvoiceStatus[] } = {}
): Promise<GetInvoiceResult> {
  const client = newClient()
  const deadline =
    options.timeoutMs === undefined
      ? Date.parse(state.createdAt) + INVOICE_EXPIRY_SECONDS * 1000 + 15_000
      : Date.now() + options.timeoutMs
  let previous: FiberInvoiceStatus | undefined

  for (;;) {
    const invoice = await client.getInvoice({ payment_hash: state.paymentHash })
    if (invoice.status !== previous) {
      console.log(`${new Date().toISOString()} status=${invoice.status}`)
      previous = invoice.status
    }
    if (accept.includes(invoice.status)) return invoice
    if (options.failOn?.includes(invoice.status)) {
      throw new Error(`Invoice reached ${invoice.status} while waiting`)
    }
    if (Date.now() > deadline) {
      throw new Error(
        `Stopped polling at status=${invoice.status}. Last change did not reach ${accept.join(" or ")}.`
      )
    }
    await delay(POLL_INTERVAL_MS)
  }
}

function logInvoice(state: SpikeState, invoice: GetInvoiceResult): void {
  console.log(
    `${new Date().toISOString()} status=${invoice.status} invoice_address=${invoice.invoice_address} payment_hash=${state.paymentHash} hash_algorithm=${state.hashAlgorithm}`
  )
}

function isHashMismatch(error: unknown): error is FiberRpcError {
  return error instanceof FiberRpcError && /hash ?mismatch/i.test(error.message)
}

function formatElapsed(createdAt: string): string {
  const started = Date.parse(createdAt)
  if (Number.isNaN(started)) return "an unknown duration"
  const seconds = Math.max(0, Math.round((Date.now() - started) / 1000))
  return `${seconds}s`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error)
  console.error(message)
  process.exit(1)
})
