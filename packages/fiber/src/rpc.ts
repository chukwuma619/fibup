import {
  isChannelReady,
  readChannelList,
  summarizeInboundLiquidity,
  type FiberChannel,
  type InboundLiquiditySummary,
} from "./channels.ts"
import { FiberRpcError } from "./errors.ts"
import type { FiberHashAlgorithm } from "./hash.ts"
import { isHash256, parseFiberHex, toFiberHex } from "./hex.ts"
import {
  readDryRunPayment,
  readKeysendResult,
  type DryRunPayment,
  type KeysendResult,
} from "./payment.ts"
import {
  isFiberCurrency,
  isFiberInvoiceStatus,
  type FiberCurrency,
  type FiberInvoiceStatus,
} from "./types.ts"

const DEFAULT_RPC_TIMEOUT_MS = 10_000

export type CreatedInvoice = {
  invoiceAddress: string
  paymentHash: string
  amountShannons: bigint
  currency: FiberCurrency
}

export type InvoiceSnapshot = CreatedInvoice & {
  status: FiberInvoiceStatus
}

export type NewInvoiceParams = {
  amount: string
  currency: FiberCurrency
  payment_hash: string
  expiry: string
  final_expiry_delta: string
  hash_algorithm: FiberHashAlgorithm
  description?: string
}

type FiberFetch = (url: string, init?: RequestInit) => Promise<Response>

export class FiberClient {
  readonly url: string
  private readonly fetchImpl: FiberFetch
  private readonly timeoutMs: number
  private nextId = 0

  constructor(
    url: string,
    fetchImpl: FiberFetch = fetch,
    options: { timeoutMs?: number } = {}
  ) {
    if (url.trim().length === 0) {
      throw new Error("Fiber RPC URL is required")
    }
    const timeoutMs = options.timeoutMs ?? DEFAULT_RPC_TIMEOUT_MS
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
      throw new Error("Fiber RPC timeoutMs must be a positive integer")
    }
    this.url = url
    this.fetchImpl = fetchImpl
    this.timeoutMs = timeoutMs
  }

  async newInvoice(params: NewInvoiceParams): Promise<CreatedInvoice> {
    assertNoPreimage(params)
    const result = await this.call("new_invoice", params)
    return readCreatedInvoice(result, "new_invoice")
  }

  async getInvoice(paymentHash: string): Promise<InvoiceSnapshot> {
    const result = await this.call("get_invoice", {
      payment_hash: requireHash(paymentHash),
    })
    return readInvoiceSnapshot(result, "get_invoice")
  }

  async cancelInvoice(paymentHash: string): Promise<InvoiceSnapshot> {
    const result = await this.call("cancel_invoice", {
      payment_hash: requireHash(paymentHash),
    })
    return readInvoiceSnapshot(result, "cancel_invoice")
  }

  async settleInvoice(paymentHash: string, preimageHex: string): Promise<void> {
    await this.call("settle_invoice", {
      payment_hash: requireHash(paymentHash),
      payment_preimage: requireHash(preimageHex),
    })
  }

  async parseInvoice(invoice: string): Promise<CreatedInvoice> {
    const address = requireInvoiceAddress(invoice)
    const result = await this.call("parse_invoice", { invoice: address })
    const record = requireRecord(result, "parse_invoice")
    return readCreatedInvoice(
      { invoice_address: address, invoice: record.invoice },
      "parse_invoice"
    )
  }

  async dryRunPayment(invoice: string): Promise<DryRunPayment> {
    const address = requireInvoiceAddress(invoice)
    const result = await this.call("send_payment", {
      invoice: address,
      dry_run: true,
    })
    return readDryRunPayment(result)
  }

  async listChannels(
    params: {
      pubkey?: string
      includeClosed?: boolean
      onlyPending?: boolean
    } = {}
  ): Promise<FiberChannel[]> {
    const body: Record<string, unknown> = {}
    if (params.pubkey !== undefined) body.pubkey = params.pubkey
    if (params.includeClosed !== undefined) {
      body.include_closed = params.includeClosed
    }
    if (params.onlyPending !== undefined) {
      body.only_pending = params.onlyPending
    }
    const result = await this.call("list_channels", body)
    return readChannelList(result)
  }

  async sendKeysend(input: {
    targetPubkey: string
    amountShannons: bigint
    maxFeeShannons?: bigint
  }): Promise<KeysendResult> {
    const targetPubkey = input.targetPubkey.trim()
    if (targetPubkey.length === 0) {
      throw new Error("targetPubkey is required")
    }
    if (input.amountShannons <= 0n) {
      throw new Error("keysend amount must be positive")
    }
    const param: Record<string, unknown> = {
      target_pubkey: targetPubkey,
      amount: toFiberHex(input.amountShannons),
      keysend: true,
    }
    if (input.maxFeeShannons !== undefined) {
      param.max_fee_amount = toFiberHex(input.maxFeeShannons)
    }
    const result = await this.call("send_payment", param)
    return readKeysendResult(result)
  }

  async sendInvoicePayment(
    invoice: string,
    options: { maxFeeShannons?: bigint } = {}
  ): Promise<KeysendResult> {
    const address = requireInvoiceAddress(invoice)
    const param: Record<string, unknown> = { invoice: address }
    if (options.maxFeeShannons !== undefined) {
      param.max_fee_amount = toFiberHex(options.maxFeeShannons)
    }
    const result = await this.call("send_payment", param)
    return readKeysendResult(result)
  }

  private async call(
    method: string,
    param: Record<string, unknown>
  ): Promise<unknown> {
    const id = this.nextId + 1
    this.nextId = id
    let response: Response
    try {
      response = await this.fetchImpl(this.url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id,
          method,
          params: [param],
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : "request failed"
      throw new FiberRpcError(message, 0, method)
    }

    if (!response.ok) {
      throw new FiberRpcError(
        `Fiber RPC HTTP ${response.status}`,
        response.status,
        method
      )
    }

    let body: unknown
    try {
      body = await response.json()
    } catch {
      throw new FiberRpcError("Fiber RPC returned invalid JSON", -1, method)
    }
    const record = requireRecord(body, method)
    if (
      "error" in record &&
      record.error !== undefined &&
      record.error !== null
    ) {
      const error = requireRecord(record.error, method)
      const message =
        typeof error.message === "string" ? error.message : "Fiber RPC error"
      const code = typeof error.code === "number" ? error.code : -1
      throw new FiberRpcError(message, code, method)
    }
    if (!("result" in record)) {
      throw new FiberRpcError("Fiber RPC response has no result", -1, method)
    }
    return record.result
  }
}

export { isChannelReady, summarizeInboundLiquidity }
export type { FiberChannel, InboundLiquiditySummary }

function assertNoPreimage(params: NewInvoiceParams): void {
  if ("payment_preimage" in params) {
    throw new Error("a hold invoice must not include payment_preimage")
  }
}

function requireHash(value: string): string {
  const hash = value.trim().toLowerCase()
  if (!isHash256(hash)) {
    throw new Error("expected a 32-byte 0x-prefixed hash")
  }
  return hash
}

function requireInvoiceAddress(value: string): string {
  const address = value.trim()
  if (address.length === 0) {
    throw new Error("invoice address is required")
  }
  return address
}

function readCreatedInvoice(value: unknown, method: string): CreatedInvoice {
  const record = requireRecord(value, method)
  const invoice = requireRecord(record.invoice, method)
  const data = requireRecord(invoice.data, method)
  const rawHash =
    typeof data.payment_hash === "string"
      ? data.payment_hash.trim().toLowerCase()
      : ""
  if (!isHash256(rawHash)) {
    throw new FiberRpcError(
      "invoice response has invalid payment_hash",
      -1,
      method
    )
  }
  const currency = typeof invoice.currency === "string" ? invoice.currency : ""
  if (!isFiberCurrency(currency)) {
    throw new FiberRpcError(
      `unexpected invoice currency: ${currency}`,
      -1,
      method
    )
  }
  const address =
    typeof record.invoice_address === "string"
      ? record.invoice_address.trim()
      : ""
  if (address.length === 0) {
    throw new FiberRpcError(
      "invoice response has no invoice_address",
      -1,
      method
    )
  }
  return {
    invoiceAddress: address,
    paymentHash: rawHash,
    amountShannons: readAmount(invoice.amount, method),
    currency,
  }
}

function readInvoiceSnapshot(value: unknown, method: string): InvoiceSnapshot {
  const created = readCreatedInvoice(value, method)
  const record = requireRecord(value, method)
  const status = typeof record.status === "string" ? record.status : ""
  if (!isFiberInvoiceStatus(status)) {
    throw new FiberRpcError(`unexpected invoice status: ${status}`, -1, method)
  }
  return { ...created, status }
}

function readAmount(value: unknown, method: string): bigint {
  if (typeof value !== "string") {
    throw new FiberRpcError(
      "invoice amount must be a Fiber hex integer",
      -1,
      method
    )
  }
  try {
    return parseFiberHex(value)
  } catch (error) {
    throw new FiberRpcError(
      error instanceof Error
        ? error.message
        : "invoice amount must be a Fiber hex integer",
      -1,
      method
    )
  }
}

function requireRecord(
  value: unknown,
  method: string
): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new FiberRpcError("Fiber RPC response was not an object", -1, method)
  }
  return value as Record<string, unknown>
}
