import { describe, expect, test } from "bun:test"

import { buildHoldInvoiceParams, newHoldInvoice } from "./invoice.js"
import { FiberClient } from "./rpc.js"
import type { InvoiceResult, NewInvoiceParams } from "./types.js"

const PAYMENT_HASH = `0x${"ab".repeat(32)}` as const

describe("buildHoldInvoiceParams", () => {
  test("never includes payment_preimage", () => {
    const params = buildHoldInvoiceParams({
      amountShannons: 100_000_000n,
      paymentHash: PAYMENT_HASH,
      description: "Fibup hold-spike",
    })

    expect(params.payment_preimage).toBe(undefined)
    expect(Object.hasOwn(params, "payment_preimage")).toBe(false)
    expect(params.payment_hash).toBe(PAYMENT_HASH)
    expect(params.currency).toBe("Fibt")
    expect(params.hash_algorithm).toBe("ckb_hash")
    expect(params.expiry).toBe("0x1194")
    expect(params.final_expiry_delta).toBe("0xdbba00")
    expect(params.amount).toBe("0x5f5e100")
  })

  test("rejects a caller that tries to attach a preimage", () => {
    const input = {
      amountShannons: 1n,
      paymentHash: PAYMENT_HASH,
      payment_preimage: `0x${"cd".repeat(32)}`,
    }

    expect(() =>
      buildHoldInvoiceParams(
        input as Parameters<typeof buildHoldInvoiceParams>[0]
      )
    ).toThrow(/payment_preimage/)
  })
})

describe("newHoldInvoice", () => {
  test("sends the hold params and checks the returned payment hash", async () => {
    let captured: NewInvoiceParams | undefined
    const client = new FiberClient("http://127.0.0.1:8227")
    client.newInvoice = async (params) => {
      captured = params
      const result: InvoiceResult = {
        invoice_address: "fibt1example",
        invoice: {
          currency: params.currency,
          amount: params.amount,
          data: {
            timestamp: "0x1",
            payment_hash: params.payment_hash ?? PAYMENT_HASH,
            attrs: [],
          },
        },
      }
      return result
    }

    await newHoldInvoice(client, {
      amountShannons: 100_000_000n,
      paymentHash: PAYMENT_HASH,
    })

    expect(captured).toBeDefined()
    expect(Object.hasOwn(captured ?? {}, "payment_preimage")).toBe(false)
  })
})
