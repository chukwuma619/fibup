import { readFile, rename, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import {
  bytesToHex,
  FiberClient,
  FiberRpcError,
  hexToBytes,
  isFiberCurrency,
  isFiberHashAlgorithm,
  isHash256,
  newHoldInvoice,
  paymentHash,
  randomPreimage,
  settleHoldInvoice,
  type FiberCurrency,
  type FiberHashAlgorithm,
  type FiberInvoiceStatus,
  type InvoiceSnapshot,
} from "@workspace/fiber"

const DEFAULT_RPC_URL = "http://127.0.0.1:8227"
const DEFAULT_CURRENCY: FiberCurrency = "Fibt"
const DEFAULT_AMOUNT_SHANNONS = 100_000_000n
const DEFAULT_HASH_ALGORITHM: FiberHashAlgorithm = "ckb_hash"
const SHANNONS_PER_CKB = 100_000_000n
const POLL_MS = 2_000
const SETTLE_CONFIRM_MS = 60_000
const DESCRIPTION = "Fibup hold spike"
const USAGE = "usage: bun scripts/hold-spike.ts <create|wait|settle|cancel>"

type SpikeCommand = "create" | "wait" | "settle" | "cancel"

type SpikeConfig = {
  rpcUrl: string
  currency: FiberCurrency
  amountShannons: bigint
  hashAlgorithm: FiberHashAlgorithm
}

type SpikeState = {
  rpcUrl: string
  currency: FiberCurrency
  amountShannons: string
  hashAlgorithm: FiberHashAlgorithm
  paymentHash: string
  invoiceAddress: string
  preimage: string
}

type SpikeFetch = (url: string, init?: RequestInit) => Promise<Response>

type Runtime = {
  env: NodeJS.ProcessEnv
  statePath: string
  fetchImpl?: SpikeFetch
  now: () => number
  sleep: (ms: number) => Promise<void>
  stdout: (line: string) => void
  stderr: (line: string) => void
}

export type HoldSpikeOptions = {
  env?: NodeJS.ProcessEnv
  statePath?: string
  fetchImpl?: SpikeFetch
  now?: () => number
  sleep?: (ms: number) => Promise<void>
  stdout?: (line: string) => void
  stderr?: (line: string) => void
}

export function spikeConfigFromEnv(env: NodeJS.ProcessEnv): SpikeConfig {
  const currency = envValue(env, "FIBER_CURRENCY") ?? DEFAULT_CURRENCY
  if (!isFiberCurrency(currency)) {
    throw new Error("FIBER_CURRENCY must be Fibb, Fibt, or Fibd")
  }
  const hashAlgorithm =
    envValue(env, "FIBER_HASH_ALGORITHM") ?? DEFAULT_HASH_ALGORITHM
  if (!isFiberHashAlgorithm(hashAlgorithm)) {
    throw new Error("FIBER_HASH_ALGORITHM must be ckb_hash or sha256")
  }
  return {
    rpcUrl: parseRpcUrl(envValue(env, "FIBER_RPC_URL") ?? DEFAULT_RPC_URL),
    currency,
    amountShannons: parseAmount(
      envValue(env, "FIBER_SPIKE_AMOUNT_SHANNONS") ??
        DEFAULT_AMOUNT_SHANNONS.toString()
    ),
    hashAlgorithm,
  }
}

export async function runHoldSpike(
  argv: readonly string[],
  options: HoldSpikeOptions = {}
): Promise<number> {
  const runtime = runtimeFrom(options)
  try {
    await execute(parseCommand(argv), runtime)
    return 0
  } catch (error) {
    runtime.stderr(error instanceof Error ? error.message : "hold spike failed")
    if (isHashMismatch(error)) {
      runtime.stderr("Create again with FIBER_HASH_ALGORITHM=sha256")
    }
    return 1
  }
}

async function execute(command: SpikeCommand, runtime: Runtime): Promise<void> {
  switch (command) {
    case "create":
      await createInvoice(runtime)
      return
    case "wait":
      await waitForHold(runtime)
      return
    case "settle":
      await settleHeldInvoice(runtime)
      return
    case "cancel":
      await cancelHeldInvoice(runtime)
      return
    default: {
      const exhaustive: never = command
      throw new Error(`unsupported command: ${String(exhaustive)}`)
    }
  }
}

async function createInvoice(runtime: Runtime): Promise<void> {
  const previous = await readOptionalState(runtime.statePath)
  if (previous !== null) {
    await assertPreviousInvoiceCanBeReplaced(previous, runtime)
  }

  const config = spikeConfigFromEnv(runtime.env)
  const client = clientFor(config.rpcUrl, runtime)
  const preimage = randomPreimage()
  const created = await newHoldInvoice(client, {
    amountShannons: config.amountShannons,
    preimage,
    currency: config.currency,
    hashAlgorithm: config.hashAlgorithm,
    description: DESCRIPTION,
  })
  const snapshot = await client.getInvoice(created.paymentHash)
  if (
    snapshot.status !== "Open" ||
    snapshot.invoiceAddress !== created.invoiceAddress ||
    snapshot.amountShannons !== created.amountShannons ||
    snapshot.currency !== created.currency
  ) {
    await client.cancelInvoice(created.paymentHash)
    throw new Error("node invoice did not match the hold invoice just created")
  }

  const state: SpikeState = {
    rpcUrl: config.rpcUrl,
    currency: config.currency,
    amountShannons: config.amountShannons.toString(),
    hashAlgorithm: config.hashAlgorithm,
    paymentHash: created.paymentHash,
    invoiceAddress: created.invoiceAddress,
    preimage: bytesToHex(preimage),
  }
  try {
    await writeState(runtime.statePath, state)
  } catch (error) {
    await client.cancelInvoice(created.paymentHash)
    throw new Error(
      "Could not save the preimage. The invoice was cancelled so it cannot be paid.",
      { cause: error }
    )
  }
  writeLines(runtime.stdout, [
    ...invoiceLines(snapshot),
    `hash_algorithm: ${config.hashAlgorithm}`,
    "Pay this invoice from Fiber Studio, then run: bun scripts/hold-spike.ts wait",
  ])
}

async function waitForHold(runtime: Runtime): Promise<void> {
  const state = await readRequiredState(runtime.statePath)
  const client = clientFor(state.rpcUrl, runtime)
  let sawOpen = false
  for (;;) {
    const snapshot = await client.getInvoice(state.paymentHash)
    assertSameInvoice(state, snapshot)
    switch (snapshot.status) {
      case "Open":
        if (!sawOpen) {
          runtime.stdout("status: Open")
          sawOpen = true
        }
        await runtime.sleep(POLL_MS)
        break
      case "Received":
        runtime.stdout("status: Received")
        runtime.stdout(
          "Payment is held. Next: bun scripts/hold-spike.ts settle"
        )
        runtime.stdout("Or refund it: bun scripts/hold-spike.ts cancel")
        return
      case "Paid":
        throw new Error(
          "Invoice is already Paid. Run settle to print the preimage."
        )
      case "Cancelled":
      case "Expired":
        throw new Error(
          `Invoice is ${snapshot.status}. Run create to start another one.`
        )
      default: {
        const exhaustive: never = snapshot.status
        throw new Error(`unexpected invoice status: ${String(exhaustive)}`)
      }
    }
  }
}

async function settleHeldInvoice(runtime: Runtime): Promise<void> {
  const state = await readRequiredState(runtime.statePath)
  const client = clientFor(state.rpcUrl, runtime)
  const current = await client.getInvoice(state.paymentHash)
  assertSameInvoice(state, current)
  switch (current.status) {
    case "Paid":
      writeLines(runtime.stdout, receiptLines(state, current))
      return
    case "Received":
      break
    case "Open":
      throw new Error(
        "Invoice is still Open. Pay it from Fiber Studio, then run wait."
      )
    case "Cancelled":
    case "Expired":
      throw new Error(
        `Invoice is ${current.status}. Run create to start another one.`
      )
    default: {
      const exhaustive: never = current.status
      throw new Error(`unexpected invoice status: ${String(exhaustive)}`)
    }
  }

  await settleHoldInvoice(client, {
    paymentHash: state.paymentHash,
    preimage: hexToBytes(state.preimage),
    hashAlgorithm: state.hashAlgorithm,
  })
  const paid = await pollInvoice(
    client,
    state,
    runtime,
    SETTLE_CONFIRM_MS,
    (status) => status === "Paid"
  )
  assertSameInvoice(state, paid)
  if (paid.status !== "Paid") {
    throw new Error(
      "settle_invoice was accepted, but the invoice is not Paid yet. Run settle again to check."
    )
  }
  writeLines(runtime.stdout, receiptLines(state, paid))
}

async function cancelHeldInvoice(runtime: Runtime): Promise<void> {
  const state = await readRequiredState(runtime.statePath)
  const client = clientFor(state.rpcUrl, runtime)
  const current = await client.getInvoice(state.paymentHash)
  assertSameInvoice(state, current)
  switch (current.status) {
    case "Cancelled":
      runtime.stdout("Invoice is already Cancelled.")
      return
    case "Expired":
      runtime.stdout("Invoice is already Expired.")
      return
    case "Paid":
      throw new Error("Invoice is Paid and cannot be cancelled.")
    case "Open":
    case "Received":
      break
    default: {
      const exhaustive: never = current.status
      throw new Error(`unexpected invoice status: ${String(exhaustive)}`)
    }
  }

  const cancelled = await client.cancelInvoice(state.paymentHash)
  assertSameInvoice(state, cancelled)
  if (cancelled.status !== "Cancelled") {
    throw new Error(`cancel_invoice returned ${cancelled.status}`)
  }
  runtime.stdout("Cancelled. A held payment fails back to the wallet.")
  writeLines(runtime.stdout, invoiceLines(cancelled))
}

async function assertPreviousInvoiceCanBeReplaced(
  previous: SpikeState,
  runtime: Runtime
): Promise<void> {
  const client = clientFor(previous.rpcUrl, runtime)
  let snapshot: InvoiceSnapshot
  try {
    snapshot = await client.getInvoice(previous.paymentHash)
  } catch (error) {
    if (isInvoiceNotFound(error)) return
    throw new Error(
      "Refusing to replace the saved preimage because the existing invoice could not be read.",
      { cause: error }
    )
  }
  assertSameInvoice(previous, snapshot)
  switch (snapshot.status) {
    case "Open":
    case "Received":
      throw new Error(
        "A payment is still open on the saved invoice. Run wait, then settle or cancel, before creating another."
      )
    case "Paid":
      runtime.stdout("Previous invoice is Paid.")
      writeLines(runtime.stdout, receiptLines(previous, snapshot))
      return
    case "Cancelled":
    case "Expired":
      return
    default: {
      const exhaustive: never = snapshot.status
      throw new Error(`unexpected invoice status: ${String(exhaustive)}`)
    }
  }
}

async function pollInvoice(
  client: FiberClient,
  state: SpikeState,
  runtime: Runtime,
  timeoutMs: number | null,
  done: (status: FiberInvoiceStatus) => boolean
): Promise<InvoiceSnapshot> {
  const started = runtime.now()
  for (;;) {
    const snapshot = await client.getInvoice(state.paymentHash)
    assertSameInvoice(state, snapshot)
    if (done(snapshot.status)) return snapshot
    if (timeoutMs !== null && runtime.now() - started >= timeoutMs) {
      return snapshot
    }
    await runtime.sleep(POLL_MS)
  }
}

function clientFor(url: string, runtime: Runtime): FiberClient {
  if (runtime.fetchImpl === undefined) return new FiberClient(url)
  return new FiberClient(url, runtime.fetchImpl)
}

function parseCommand(argv: readonly string[]): SpikeCommand {
  const [command, extra] = argv
  if (command === undefined || extra !== undefined) {
    throw new Error(USAGE)
  }
  switch (command) {
    case "create":
    case "wait":
    case "settle":
    case "cancel":
      return command
    default:
      throw new Error(USAGE)
  }
}

function runtimeFrom(options: HoldSpikeOptions): Runtime {
  return {
    env: options.env ?? process.env,
    statePath: options.statePath ?? defaultStatePath(),
    fetchImpl: options.fetchImpl,
    now: options.now ?? Date.now,
    sleep:
      options.sleep ??
      ((ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms))),
    stdout: options.stdout ?? ((line) => console.log(line)),
    stderr: options.stderr ?? ((line) => console.error(line)),
  }
}

function defaultStatePath(): string {
  return join(dirname(fileURLToPath(import.meta.url)), ".hold-spike-state.json")
}

function invoiceLines(snapshot: InvoiceSnapshot): string[] {
  return [
    `invoice_address: ${snapshot.invoiceAddress}`,
    `payment_hash: ${snapshot.paymentHash}`,
    `amount: ${formatAmount(snapshot.amountShannons)}`,
    `currency: ${snapshot.currency}`,
    `status: ${snapshot.status}`,
  ]
}

function receiptLines(state: SpikeState, snapshot: InvoiceSnapshot): string[] {
  return [
    ...invoiceLines(snapshot),
    `hash_algorithm: ${state.hashAlgorithm}`,
    `preimage: ${state.preimage}`,
  ]
}

function formatAmount(shannons: bigint): string {
  if (shannons % SHANNONS_PER_CKB === 0n) {
    const ckb = shannons / SHANNONS_PER_CKB
    return `${shannons.toString()} shannons (${ckb.toString()} CKB)`
  }
  return `${shannons.toString()} shannons`
}

function assertSameInvoice(state: SpikeState, snapshot: InvoiceSnapshot): void {
  if (snapshot.paymentHash !== state.paymentHash) {
    throw new Error("node returned a different payment hash")
  }
  if (snapshot.invoiceAddress !== state.invoiceAddress) {
    throw new Error("node returned a different invoice address")
  }
  if (snapshot.amountShannons !== BigInt(state.amountShannons)) {
    throw new Error("node returned a different invoice amount")
  }
  if (snapshot.currency !== state.currency) {
    throw new Error("node returned a different invoice currency")
  }
}

function writeLines(
  write: (line: string) => void,
  lines: readonly string[]
): void {
  for (const line of lines) write(line)
}

async function readRequiredState(path: string): Promise<SpikeState> {
  const state = await readOptionalState(path)
  if (state === null) {
    throw new Error(
      "No hold spike state. Run create before wait, settle, or cancel."
    )
  }
  return state
}

async function readOptionalState(path: string): Promise<SpikeState | null> {
  let text: string
  try {
    text = await readFile(path, "utf8")
  } catch (error) {
    if (isEnoent(error)) return null
    throw new Error("Could not read the hold spike state.", { cause: error })
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    throw new Error(
      "Hold spike state is not valid JSON. Move it aside before creating another invoice.",
      { cause: error }
    )
  }
  return parseState(parsed)
}

async function writeState(path: string, state: SpikeState): Promise<void> {
  const temporary = `${path}.tmp`
  await writeFile(temporary, `${JSON.stringify(state, null, 2)}\n`, {
    mode: 0o600,
  })
  await rename(temporary, path)
}

function parseState(value: unknown): SpikeState {
  const record = requireRecord(value, "hold spike state is not an object")
  const hashAlgorithm = requiredString(record, "hashAlgorithm")
  if (!isFiberHashAlgorithm(hashAlgorithm)) {
    throw new Error("saved hash algorithm is not ckb_hash or sha256")
  }
  const currency = requiredString(record, "currency")
  if (!isFiberCurrency(currency)) {
    throw new Error("saved currency is not Fibb, Fibt, or Fibd")
  }
  const preimageHex = bytesToHex(
    parsePreimage(requiredString(record, "preimage"))
  )
  const savedPaymentHash = requiredString(record, "paymentHash").toLowerCase()
  if (!isHash256(savedPaymentHash)) {
    throw new Error("saved payment hash must be a 32-byte 0x-prefixed hash")
  }
  if (
    paymentHash(hexToBytes(preimageHex), hashAlgorithm) !== savedPaymentHash
  ) {
    throw new Error("saved preimage does not match the payment hash")
  }
  return {
    rpcUrl: parseRpcUrl(requiredString(record, "rpcUrl")),
    currency,
    amountShannons: parseAmount(
      requiredString(record, "amountShannons")
    ).toString(),
    hashAlgorithm,
    paymentHash: savedPaymentHash,
    invoiceAddress: requiredString(record, "invoiceAddress"),
    preimage: preimageHex,
  }
}

function parsePreimage(value: string): Uint8Array {
  let bytes: Uint8Array
  try {
    bytes = hexToBytes(value.trim().toLowerCase())
  } catch (error) {
    throw new Error("saved preimage must be 32 bytes of hex", { cause: error })
  }
  if (bytes.length !== 32) {
    throw new Error("saved preimage must be 32 bytes of hex")
  }
  return bytes
}

function parseAmount(value: string): bigint {
  if (!/^(0|[1-9][0-9]*)$/.test(value)) {
    throw new Error("amount must be a positive whole number of shannons")
  }
  const amount = BigInt(value)
  if (amount <= 0n) {
    throw new Error("amount must be a positive whole number of shannons")
  }
  return amount
}

function parseRpcUrl(value: string): string {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error("FIBER_RPC_URL must be an http(s) URL")
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("FIBER_RPC_URL must be an http(s) URL")
  }
  return value
}

function envValue(env: NodeJS.ProcessEnv, key: string): string | undefined {
  const value = env[key]
  if (value === undefined) return undefined
  const trimmed = value.trim()
  return trimmed.length === 0 ? undefined : trimmed
}

function requiredString(record: Record<string, unknown>, key: string): string {
  const value = record[key]
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`hold spike state is missing ${key}`)
  }
  return value.trim()
}

function requireRecord(
  value: unknown,
  message: string
): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(message)
  }
  return value as Record<string, unknown>
}

function isInvoiceNotFound(error: unknown): boolean {
  return (
    error instanceof FiberRpcError &&
    error.method === "get_invoice" &&
    error.message.toLowerCase().includes("not found")
  )
}

function isHashMismatch(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return /mismatch|does not match the payment hash/i.test(error.message)
}

function isEnoent(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  )
}

function invokedDirectly(): boolean {
  const entry = process.argv[1]
  if (entry === undefined) return false
  return import.meta.url === pathToFileURL(resolve(entry)).href
}

if (invokedDirectly()) {
  runHoldSpike(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code
    })
    .catch((error: unknown) => {
      console.error(
        error instanceof Error ? error.message : "hold spike failed"
      )
      process.exitCode = 1
    })
}
