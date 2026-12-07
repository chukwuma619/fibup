import { mkdtemp, readFile, rm, stat } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { describe, expect, test } from "bun:test"
import type { FiberInvoiceStatus } from "@workspace/fiber"

import { runHoldSpike, type HoldSpikeOptions } from "./hold-spike.ts"

const ADDRESS = "fibt1example"

type StoredInvoice = {
  paymentHash: string
  amount: string
  status: FiberInvoiceStatus
}

class Node {
  readonly methods: string[] = []
  readonly requests: Record<string, unknown>[] = []
  settleError: string | null = null
  /** After this many Open reads, the next read is Received. */
  receiveAfterOpenReads = 0
  private openReads = 0
  private readonly invoices = new Map<string, StoredInvoice>()

  fetch = async (_url: string, init?: RequestInit): Promise<Response> => {
    const body = JSON.parse(String(init?.body)) as {
      id: number
      method: string
      params: [Record<string, unknown>]
    }
    const param = body.params[0] ?? {}
    this.methods.push(body.method)
    this.requests.push(param)
    if (body.method === "new_invoice") {
      const paymentHash = String(param.payment_hash)
      const amount = String(param.amount)
      this.invoices.set(paymentHash, {
        paymentHash,
        amount,
        status: "Open",
      })
      return json(body.id, invoiceResult(paymentHash, amount))
    }
    if (body.method === "get_invoice") {
      const paymentHash = String(param.payment_hash)
      const stored = this.invoices.get(paymentHash)
      if (stored === undefined) {
        return json(body.id, undefined, "invoice not found")
      }
      const status = stored.status
      if (status === "Open" && this.receiveAfterOpenReads > 0) {
        this.openReads += 1
        if (this.openReads >= this.receiveAfterOpenReads) {
          stored.status = "Received"
        }
      }
      return json(body.id, invoiceResult(paymentHash, stored.amount, status))
    }
    if (body.method === "settle_invoice") {
      if (this.settleError !== null) {
        return json(body.id, undefined, this.settleError)
      }
      const paymentHash = String(param.payment_hash)
      const stored = this.invoices.get(paymentHash)
      if (stored === undefined) {
        return json(body.id, undefined, "invoice not found")
      }
      stored.status = "Paid"
      return json(body.id, {})
    }
    if (body.method === "cancel_invoice") {
      const paymentHash = String(param.payment_hash)
      const stored = this.invoices.get(paymentHash)
      if (stored === undefined) {
        return json(body.id, undefined, "invoice not found")
      }
      stored.status = "Cancelled"
      return json(
        body.id,
        invoiceResult(paymentHash, stored.amount, "Cancelled")
      )
    }
    return json(body.id, undefined, `unexpected method ${body.method}`)
  }

  status(paymentHash: string): FiberInvoiceStatus {
    return this.required(paymentHash).status
  }

  setStatus(paymentHash: string, status: FiberInvoiceStatus): void {
    this.required(paymentHash).status = status
  }

  private required(paymentHash: string): StoredInvoice {
    const stored = this.invoices.get(paymentHash)
    if (stored === undefined) throw new Error("missing invoice")
    return stored
  }
}

describe("hold spike", () => {
  test("creates a hold invoice and keeps the preimage out of stdout", async () => {
    const node = new Node()
    const harness = await start(node)
    const code = await runHoldSpike(["create"], harness.options)
    const state = await readState(harness.statePath)

    expect(code).toBe(0)
    expect(node.requests[0]).not.toHaveProperty("payment_preimage")
    expect(node.requests[0]).toMatchObject({
      currency: "Fibt",
      amount: "0x5f5e100",
      hash_algorithm: "ckb_hash",
      description: "Fibup hold spike",
    })
    expect(harness.stdout.join("\n")).toContain(`invoice_address: ${ADDRESS}`)
    expect(harness.stdout.join("\n")).not.toContain(state.preimage)
    expect(harness.stderr).toEqual([])
    expect(state.preimage).toMatch(/^0x[0-9a-f]{64}$/)
    const mode = (await stat(harness.statePath)).mode & 0o777
    expect(mode).toBe(0o600)
    await harness.remove()
  })

  test("refuses to replace an invoice that is still Received", async () => {
    const node = new Node()
    const harness = await start(node)
    expect(await runHoldSpike(["create"], harness.options)).toBe(0)
    const state = await readState(harness.statePath)
    node.setStatus(state.paymentHash, "Received")
    const calls = node.methods.length

    const code = await runHoldSpike(["create"], harness.options)

    expect(code).toBe(1)
    expect(node.methods.slice(calls)).toEqual(["get_invoice"])
    expect(harness.stdout.join("\n")).not.toContain(state.preimage)
    expect(harness.stderr.join("\n")).toContain("still open")
    await harness.remove()
  })

  test("prints a settled preimage before starting another invoice", async () => {
    const node = new Node()
    const harness = await start(node)
    expect(await runHoldSpike(["create"], harness.options)).toBe(0)
    const previous = await readState(harness.statePath)
    node.setStatus(previous.paymentHash, "Paid")
    harness.stdout.length = 0

    const code = await runHoldSpike(["create"], harness.options)
    const next = await readState(harness.statePath)

    expect(code).toBe(0)
    expect(harness.stdout.join("\n")).toContain(
      `preimage: ${previous.preimage}`
    )
    expect(harness.stdout.join("\n")).not.toContain(next.preimage)
    expect(next.paymentHash).not.toBe(previous.paymentHash)
    await harness.remove()
  })

  test("waits until the invoice is Received", async () => {
    const node = new Node()
    const harness = await start(node)
    expect(await runHoldSpike(["create"], harness.options)).toBe(0)
    const state = await readState(harness.statePath)
    node.receiveAfterOpenReads = 1
    harness.stdout.length = 0

    const code = await runHoldSpike(["wait"], harness.options)

    expect(code).toBe(0)
    expect(harness.stdout).toContain("status: Open")
    expect(harness.stdout).toContain("status: Received")
    expect(harness.stdout.join("\n")).not.toContain(state.preimage)
    await harness.remove()
  })

  test("does not settle or print the preimage while the invoice is Open", async () => {
    const node = new Node()
    const harness = await start(node)
    expect(await runHoldSpike(["create"], harness.options)).toBe(0)
    const state = await readState(harness.statePath)
    harness.stdout.length = 0

    const code = await runHoldSpike(["settle"], harness.options)

    expect(code).toBe(1)
    expect(node.methods).not.toContain("settle_invoice")
    expect(harness.stdout.join("\n")).not.toContain(state.preimage)
    expect(harness.stderr.join("\n")).toContain("still Open")
    await harness.remove()
  })

  test("prints the preimage only after the invoice is Paid", async () => {
    const node = new Node()
    const harness = await start(node)
    expect(await runHoldSpike(["create"], harness.options)).toBe(0)
    const state = await readState(harness.statePath)
    node.setStatus(state.paymentHash, "Received")
    harness.stdout.length = 0

    const code = await runHoldSpike(["settle"], harness.options)

    expect(code).toBe(0)
    expect(node.methods).toContain("settle_invoice")
    expect(node.status(state.paymentHash)).toBe("Paid")
    expect(harness.stdout.join("\n")).toContain(`preimage: ${state.preimage}`)
    expect(harness.stdout.join("\n")).toContain("status: Paid")
    await harness.remove()
  })

  test("points a hash mismatch at sha256 and keeps the preimage hidden", async () => {
    const node = new Node()
    const harness = await start(node)
    expect(await runHoldSpike(["create"], harness.options)).toBe(0)
    const state = await readState(harness.statePath)
    node.setStatus(state.paymentHash, "Received")
    node.settleError = "HashMismatch"
    harness.stdout.length = 0

    const code = await runHoldSpike(["settle"], harness.options)

    expect(code).toBe(1)
    expect(harness.stderr.join("\n")).toContain("FIBER_HASH_ALGORITHM=sha256")
    expect(harness.stdout.join("\n")).not.toContain(state.preimage)
    expect(harness.stderr.join("\n")).not.toContain(state.preimage)
    await harness.remove()
  })

  test("cancels a held invoice without printing the preimage", async () => {
    const node = new Node()
    const harness = await start(node)
    expect(await runHoldSpike(["create"], harness.options)).toBe(0)
    const state = await readState(harness.statePath)
    node.setStatus(state.paymentHash, "Received")
    harness.stdout.length = 0

    const code = await runHoldSpike(["cancel"], harness.options)

    expect(code).toBe(0)
    expect(node.status(state.paymentHash)).toBe("Cancelled")
    expect(harness.stdout.join("\n")).toContain("status: Cancelled")
    expect(harness.stdout.join("\n")).not.toContain(state.preimage)
    await harness.remove()
  })

  test("rejects an unknown command", async () => {
    const harness = await start(new Node())
    const code = await runHoldSpike(["pay"], harness.options)

    expect(code).toBe(1)
    expect(harness.stderr.join("\n")).toContain("usage:")
    await harness.remove()
  })
})

function json(id: number, result: unknown, error?: string): Response {
  const body =
    error === undefined
      ? { jsonrpc: "2.0", id, result }
      : { jsonrpc: "2.0", id, error: { code: -32000, message: error } }
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  })
}

function invoiceResult(
  paymentHash: string,
  amount: string,
  status?: FiberInvoiceStatus
): Record<string, unknown> {
  const result: Record<string, unknown> = {
    invoice_address: ADDRESS,
    invoice: {
      currency: "Fibt",
      amount,
      data: { payment_hash: paymentHash },
    },
  }
  if (status !== undefined) result.status = status
  return result
}

async function start(node: Node): Promise<{
  options: HoldSpikeOptions
  statePath: string
  stdout: string[]
  stderr: string[]
  remove: () => Promise<void>
}> {
  const directory = await mkdtemp(join(tmpdir(), "fibup-hold-spike-"))
  const stdout: string[] = []
  const stderr: string[] = []
  let now = 0
  return {
    statePath: join(directory, "state.json"),
    stdout,
    stderr,
    remove: () => rm(directory, { recursive: true, force: true }),
    options: {
      env: {},
      statePath: join(directory, "state.json"),
      fetchImpl: node.fetch,
      stdout: (line) => stdout.push(line),
      stderr: (line) => stderr.push(line),
      now: () => now,
      sleep: async (ms) => {
        now += ms
      },
    },
  }
}

async function readState(path: string): Promise<{
  preimage: string
  paymentHash: string
}> {
  const parsed: unknown = JSON.parse(await readFile(path, "utf8"))
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("state was not an object")
  }
  const preimage = Reflect.get(parsed, "preimage")
  const paymentHash = Reflect.get(parsed, "paymentHash")
  if (typeof preimage !== "string" || typeof paymentHash !== "string") {
    throw new Error("state is missing the preimage")
  }
  return { preimage, paymentHash }
}
