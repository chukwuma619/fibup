import { describe, expect, test } from "bun:test"

import {
  FiberClient,
  MIN_FINAL_EXPIRY_DELTA_MS,
  buildHoldInvoiceParams,
  paymentHash,
  settleHoldInvoice,
  summarizeInboundLiquidity,
} from "../src/index.ts"

const PREIMAGE = new Uint8Array(32).fill(7)

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  })
}

describe("fiber", () => {
  test("computes ckb_hash and sha256 payment hashes", () => {
    expect(paymentHash(new TextEncoder().encode("hello"), "ckb_hash")).toBe(
      "0x2da1289373a9f6b7ed21db948f4dc5d942cf4023eaef1d5a2b1a45b9d12d1036"
    )
    expect(paymentHash(new Uint8Array(), "ckb_hash")).toBe(
      "0x44f4c69744d5f8c55d642062949dcae49bc4e7ef43d388c5a12f42b5633d163e"
    )
    expect(paymentHash(new TextEncoder().encode("hello"), "sha256")).toBe(
      "0x2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
    )
  })

  test("builds hold invoice params without preimage and enforces min final_expiry_delta", () => {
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

    expect(() =>
      buildHoldInvoiceParams({
        amountShannons: 1n,
        preimage: PREIMAGE,
        finalExpiryDeltaMs: MIN_FINAL_EXPIRY_DELTA_MS - 1,
      })
    ).toThrow("final_expiry_delta")
  })

  test("refuses to settle when preimage does not match payment hash", async () => {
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

  test("lists channels and summarizes ready inbound liquidity by asset", async () => {
    const client = new FiberClient("http://127.0.0.1:8227", async () =>
      jsonResponse({
        jsonrpc: "2.0",
        id: 1,
        result: {
          channels: [
            {
              channel_id: `0x${"aa".repeat(32)}`,
              pubkey: "02aa",
              state: { state_name: "CHANNEL_READY" },
              enabled: true,
              local_balance: "0x5f5e100",
              remote_balance: "0xbebc200",
              funding_udt_type_script: null,
            },
            {
              channel_id: `0x${"bb".repeat(32)}`,
              pubkey: "02bb",
              state: { state_name: "ChannelReady" },
              enabled: false,
              local_balance: "0x5f5e100",
              remote_balance: "0x3b9aca00",
            },
            {
              channel_id: `0x${"cc".repeat(32)}`,
              pubkey: "02cc",
              state: { state_name: "AWAITING_TX_SIGNATURES" },
              enabled: true,
              local_balance: "0x0",
              remote_balance: "0x3b9aca00",
            },
            {
              channel_id: `0x${"dd".repeat(32)}`,
              pubkey: "02dd",
              state: { state_name: "CHANNEL_READY" },
              enabled: true,
              local_balance: "0x1",
              remote_balance: "0x2",
              funding_udt_type_script: {
                code_hash: "0x1142",
                hash_type: "type",
                args: "0x878f",
              },
            },
          ],
        },
      })
    )

    const channels = await client.listChannels()
    expect(summarizeInboundLiquidity(channels)).toEqual({
      maxInbound: 200_000_000n,
      totalInbound: 200_000_000n,
      totalOutbound: 100_000_000n,
      readyChannels: 1,
    })
    expect(
      summarizeInboundLiquidity(channels, { udtCodeHash: "0x1142" })
    ).toEqual({
      maxInbound: 2n,
      totalInbound: 2n,
      totalOutbound: 1n,
      readyChannels: 1,
    })
  })
})
