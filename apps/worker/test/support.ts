import { openTestDatabase, type TestDatabase } from "@workspace/db/testing"
import { createOrder } from "@workspace/db/web"
import { insertPriceTick, type WorkerOrder } from "@workspace/db/worker"
import {
  FiberClient,
  FiberRpcError,
  hexToBytes,
  paymentHash,
  type FiberHashAlgorithm,
  type FiberInvoiceStatus,
} from "@workspace/fiber"
import type { PriceSources } from "@workspace/pricing"
import {
  MockProvider,
  type Network,
  type Product,
  type Provider,
  type ProviderName,
  type TopupRequest,
  type TopupResult,
} from "@workspace/providers"

export const QUOTED_AT = new Date("2026-12-07T12:00:00.000Z")
export const APP_SECRET = new Uint8Array(32).fill(9)

const sources: PriceSources = {
  coingeckoUsd: 20,
  coingeckoNgn: 2000,
  binanceCkbUsdt: 21,
  fetchedAt: new Date(QUOTED_AT.getTime() - 1_000),
}

export async function openDatabase(): Promise<TestDatabase> {
  return openTestDatabase()
}

export async function placeOrder(
  recipient = "08011111111",
  now = QUOTED_AT,
  provider: ProviderName = "mock",
  options: {
    deliverAt?: Date
    product?: Product
    network?: Network
    variationCode?: string
    userId?: string
    amountNgn?: number
  } = {}
): Promise<WorkerOrder> {
  const tick = await insertPriceTick({
    ...sources,
    fetchedAt: new Date(now.getTime() - 1_000),
  })
  const placed = await createOrder({
    product: options.product ?? "airtime",
    network: options.network ?? "mtn",
    recipient,
    variationCode: options.variationCode,
    currency: "NGN",
    amount: options.amountNgn ?? 100,
    fee: Math.max(10, Math.round((options.amountNgn ?? 100) * 0.02)),
    amountNgn: options.amountNgn ?? 100,
    priceTickId: tick.id,
    provider,
    userId: options.userId,
    deliverAt: options.deliverAt,
    quotedAt: now,
    now,
  })
  return {
    ...placed.order,
    preimageCiphertext: null,
    preimageNonce: null,
    preimageTag: null,
    invoiceClaimedAt: null,
  }
}

type StoredInvoice = {
  address: string
  paymentHash: string
  amount: string
  currency: string
  status: FiberInvoiceStatus
  hashAlgorithm: FiberHashAlgorithm
}

export class FiberNode {
  readonly calls: { method: string; param: Record<string, unknown> }[] = []
  holdSettle = false
  failNextNewInvoice = false
  duplicateMessage = "invoice already exists"
  onRpc?: (
    method: string,
    param: Record<string, unknown>
  ) => Promise<void> | void
  channels: Record<string, unknown>[] = [
    {
      channel_id: `0x${"aa".repeat(32)}`,
      pubkey: "02aa",
      state: { state_name: "CHANNEL_READY" },
      enabled: true,
      local_balance: "0x5f5e100",
      remote_balance: "0x3b9aca00",
      funding_udt_type_script: null,
    },
  ]
  private readonly invoices = new Map<string, StoredInvoice>()

  client(): FiberClient {
    return new FiberClient("http://127.0.0.1:8227", async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as {
        id: number
        method: string
        params: [Record<string, unknown>]
      }
      const param = body.params[0] ?? {}
      this.calls.push({ method: body.method, param })
      try {
        await this.onRpc?.(body.method, param)
        return Response.json({
          jsonrpc: "2.0",
          id: body.id,
          result: this.handle(body.method, param),
        })
      } catch (error) {
        const message = error instanceof Error ? error.message : "rpc failed"
        return Response.json({
          jsonrpc: "2.0",
          id: body.id,
          error: { code: -1, message },
        })
      }
    })
  }

  setStatus(paymentHash: string, status: FiberInvoiceStatus): void {
    const invoice = this.invoices.get(paymentHash)
    if (invoice === undefined) throw new Error("invoice is not on the node")
    invoice.status = status
  }

  createRawInvoice(input: {
    paymentHash: string
    amount: string
    currency?: string
    status?: FiberInvoiceStatus
    hashAlgorithm?: FiberHashAlgorithm
  }): StoredInvoice {
    const invoice: StoredInvoice = {
      address: `fibt1${this.invoices.size.toString(16)}`,
      paymentHash: input.paymentHash,
      amount: input.amount,
      currency: input.currency ?? "Fibt",
      status: input.status ?? "Open",
      hashAlgorithm: input.hashAlgorithm ?? "ckb_hash",
    }
    this.invoices.set(input.paymentHash, invoice)
    return invoice
  }

  private handle(
    method: string,
    param: Record<string, unknown>
  ): Record<string, unknown> {
    switch (method) {
      case "new_invoice":
        return this.newInvoice(param)
      case "get_invoice":
        return this.snapshot(this.require(param.payment_hash))
      case "cancel_invoice":
        return this.cancel(param)
      case "settle_invoice":
        return this.settle(param)
      case "list_channels":
        return { channels: this.channels }
      default:
        throw new FiberRpcError(`unexpected method ${method}`, -1, method)
    }
  }

  private newInvoice(param: Record<string, unknown>): Record<string, unknown> {
    if ("payment_preimage" in param) {
      throw new Error("hold invoice included a preimage")
    }
    if (this.failNextNewInvoice) {
      this.failNextNewInvoice = false
      throw new Error("node unavailable")
    }
    const paymentHash = stringField(param.payment_hash)
    if (this.invoices.has(paymentHash)) {
      throw new Error(this.duplicateMessage)
    }
    const invoice = this.createRawInvoice({
      paymentHash,
      amount: stringField(param.amount),
      currency: stringField(param.currency),
      hashAlgorithm: param.hash_algorithm === "sha256" ? "sha256" : "ckb_hash",
    })
    return this.snapshot(invoice)
  }

  private cancel(param: Record<string, unknown>): Record<string, unknown> {
    const invoice = this.require(param.payment_hash)
    if (invoice.status === "Paid" || invoice.status === "Cancelled") {
      throw new Error(
        `invoice can not be canceled, current status: ${invoice.status}`
      )
    }
    invoice.status = "Cancelled"
    return this.snapshot(invoice)
  }

  private settle(param: Record<string, unknown>): Record<string, unknown> {
    const invoice = this.require(param.payment_hash)
    const preimage = stringField(param.payment_preimage)
    const actual = paymentHash(hexToBytes(preimage), invoice.hashAlgorithm)
    if (actual !== invoice.paymentHash) throw new Error("hash mismatch")
    if (invoice.status !== "Received") {
      throw new Error("invoice is not held")
    }
    if (!this.holdSettle) invoice.status = "Paid"
    return {}
  }

  private require(value: unknown): StoredInvoice {
    const invoice = this.invoices.get(stringField(value))
    if (invoice === undefined) throw new Error("invoice not found")
    return invoice
  }

  private snapshot(invoice: StoredInvoice): Record<string, unknown> {
    return {
      invoice_address: invoice.address,
      status: invoice.status,
      invoice: {
        currency: invoice.currency,
        amount: invoice.amount,
        data: { payment_hash: invoice.paymentHash },
      },
    }
  }
}

export class RecordingProvider implements Provider {
  readonly name: ProviderName
  readonly purchases: TopupRequest[] = []
  readonly requeries: string[] = []

  constructor(
    private readonly inner: Provider = new MockProvider(() => QUOTED_AT)
  ) {
    this.name = inner.name
  }

  async purchase(request: TopupRequest): Promise<TopupResult> {
    this.purchases.push(request)
    return this.inner.purchase(request)
  }

  async requery(requestId: string): Promise<TopupResult> {
    this.requeries.push(requestId)
    return this.inner.requery(requestId)
  }
}

function stringField(value: unknown): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error("fiber param was empty")
  }
  return value
}
