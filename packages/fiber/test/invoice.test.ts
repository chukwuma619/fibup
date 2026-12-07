import { describe, expect, test } from "bun:test"

import { paymentHash } from "../src/hash.ts"
import { buildHoldInvoiceParams, settleHoldInvoice } from "../src/invoice.ts"
import { FiberClient } from "../src/rpc.ts"
import { MIN_FINAL_EXPIRY_DELTA_MS } from "../src/types.ts"

const PREIMAGE = new Uint8Array(32).fill(7)

describe("hold invoices", () => {
  test("sends the payment hash and keeps the preimage off the request", () => {
    const params = buildHoldInvoiceParams({
      amountShannons: 100_000_000n,
      preimage: PREIMAGE,
      description: "airtime",
    })

    expect(params).toEqual({
      amount: "0x5f5e100",
      currency: "Fibt",
      payment_hash: paymentHash(PREIMAGE, "ckb_hash"),
      expiry: "0x1194",
      final_expiry_delta: "0xdbba00",
      hash_algorithm: "ckb_hash",
      description: "airtime",
    })
    expect(params).not.toHaveProperty("payment_preimage")
  })

  test("rejects a final expiry delta below the release-build minimum", () => {
    expect(() =>
      buildHoldInvoiceParams({
        amountShannons: 1n,
        preimage: PREIMAGE,
        finalExpiryDeltaMs: MIN_FINAL_EXPIRY_DELTA_MS - 1,
      })
    ).toThrow("final_expiry_delta")
  })

  test("does not call the node when the preimage does not match", async () => {
    let calls = 0
    const client = new FiberClient("http://127.0.0.1:8227", async () => {
      calls += 1
      return new Response(null, { status: 500 })
    })

    await expect(
      settleHoldInvoice(client, {
        paymentHash: `0x${"ab".repeat(32)}`,
        preimage: PREIMAGE,
        hashAlgorithm: "ckb_hash",
      })
    ).rejects.toThrow("does not match")
    expect(calls).toBe(0)
  })
})
