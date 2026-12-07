import { describe, expect, test } from "bun:test"

import { FiberClient, FiberRpcError } from "./rpc.js"
import type { FiberHex } from "./types.js"

const HASH = `0x${"11".repeat(32)}` as FiberHex
const PREIMAGE = `0x${"22".repeat(32)}` as FiberHex

describe("FiberClient.call", () => {
  test("posts JSON-RPC 2.0 and accepts a null result", async () => {
    const original = globalThis.fetch
    let request: { method?: string; params?: unknown } | undefined
    globalThis.fetch = async (url, init) => {
      expect(String(url)).toBe("http://127.0.0.1:8227")
      expect(init?.method).toBe("POST")
      request = JSON.parse(String(init?.body)) as {
        method?: string
        params?: unknown
      }
      return new Response(
        JSON.stringify({ jsonrpc: "2.0", id: 1, result: null }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    }

    try {
      const client = new FiberClient("http://127.0.0.1:8227")
      const result = await client.settleInvoice({
        payment_hash: HASH,
        payment_preimage: PREIMAGE,
      })
      expect(result).toBe(null)
      expect(request).toEqual({
        jsonrpc: "2.0",
        id: 1,
        method: "settle_invoice",
        params: [{ payment_hash: HASH, payment_preimage: PREIMAGE }],
      })
    } finally {
      globalThis.fetch = original
    }
  })

  test("throws FiberRpcError when the body contains error", async () => {
    const original = globalThis.fetch
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          error: { code: -32603, message: "Hash mismatch" },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )

    try {
      const client = new FiberClient("http://127.0.0.1:8227")
      await expect(
        client.settleInvoice({
          payment_hash: HASH,
          payment_preimage: PREIMAGE,
        })
      ).rejects.toBeInstanceOf(FiberRpcError)
    } finally {
      globalThis.fetch = original
    }
  })
})
