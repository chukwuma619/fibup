import { describe, expect, test } from "bun:test"

import { paymentHash } from "../src/hash.ts"
import { FiberClient, FiberRpcError } from "../src/index.ts"
import { newHoldInvoice } from "../src/invoice.ts"

const PREIMAGE = new Uint8Array(32).fill(7)
const HASH = paymentHash(PREIMAGE, "ckb_hash")

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  })
}

function invoiceBody(hash: string, status?: string) {
  const result: Record<string, unknown> = {
    invoice_address: "fibt1example",
    invoice: {
      currency: "Fibt",
      amount: "0x5f5e100",
      data: { payment_hash: hash },
    },
  }
  if (status !== undefined) result.status = status
  return result
}

describe("Fiber RPC", () => {
  test("creates a hold invoice with one positional param", async () => {
    const requests: unknown[] = []
    const client = new FiberClient(
      "http://127.0.0.1:8227",
      async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as {
          id: number
          method: string
          params: unknown[]
        }
        requests.push(body)
        const hash = (body.params[0] as { payment_hash: string }).payment_hash
        return jsonResponse({
          jsonrpc: "2.0",
          id: body.id,
          result: invoiceBody(hash),
        })
      }
    )

    const created = await newHoldInvoice(client, {
      amountShannons: 100_000_000n,
      preimage: PREIMAGE,
    })

    expect(created.paymentHash).toBe(HASH)
    expect(created.invoiceAddress).toBe("fibt1example")
    expect(created.preimage).toBe(PREIMAGE)
    const request = requests[0] as {
      method: string
      params: Record<string, unknown>[]
    }
    expect(request.method).toBe("new_invoice")
    expect(request.params).toHaveLength(1)
    expect(request.params[0]).not.toHaveProperty("payment_preimage")
  })

  test("rejects a node that returns a different payment hash", async () => {
    const client = new FiberClient("http://127.0.0.1:8227", async () =>
      jsonResponse({
        jsonrpc: "2.0",
        id: 1,
        result: invoiceBody(`0x${"11".repeat(32)}`),
      })
    )

    await expect(
      newHoldInvoice(client, {
        amountShannons: 100_000_000n,
        preimage: PREIMAGE,
      })
    ).rejects.toThrow("does not match")
  })

  test("reads a held invoice and a dry-run fee", async () => {
    const client = new FiberClient(
      "http://127.0.0.1:8227",
      async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as {
          id: number
          method: string
        }
        if (body.method === "get_invoice") {
          return jsonResponse({
            jsonrpc: "2.0",
            id: body.id,
            result: invoiceBody(HASH, "Received"),
          })
        }
        return jsonResponse({
          jsonrpc: "2.0",
          id: body.id,
          result: {
            payment_hash: HASH,
            status: "Created",
            fee: "0x3e8",
            routers: [{ nodes: [{ pubkey: "02aa" }, { pubkey: "02bb" }] }],
          },
        })
      }
    )

    const invoice = await client.getInvoice(HASH)
    expect(invoice.status).toBe("Received")
    const preview = await client.dryRunPayment("fibt1example")
    expect(preview.feeShannons).toBe(1000n)
    expect(preview.hopCount).toBe(2)
    expect(preview.status).toBe("Created")
  })

  test("leaves hop count empty when the node omits routers", async () => {
    const client = new FiberClient(
      "http://127.0.0.1:8227",
      async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as { id: number }
        return jsonResponse({
          jsonrpc: "2.0",
          id: body.id,
          result: {
            payment_hash: HASH,
            status: "Created",
            fee: "0x0",
          },
        })
      }
    )

    const preview = await client.dryRunPayment("fibt1example")
    expect(preview.hopCount).toBeNull()
    expect(preview.feeShannons).toBe(0n)
  })

  test("surfaces a Fiber error message", async () => {
    const client = new FiberClient("http://127.0.0.1:8227", async () =>
      jsonResponse({
        jsonrpc: "2.0",
        id: 1,
        error: { code: -32000, message: "invoice not found" },
      })
    )

    await expect(client.getInvoice(HASH)).rejects.toBeInstanceOf(FiberRpcError)
    await expect(client.getInvoice(HASH)).rejects.toThrow("invoice not found")
  })
})
