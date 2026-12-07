import { describe, expect, test } from "bun:test"

import { MockProvider } from "./mock.js"
import type { PurchaseInput, PurchaseResult } from "./types.js"

describe("MockProvider", () => {
  test("delivers the sandbox success number, including 234 and dashed forms", async () => {
    const provider = new MockProvider()
    for (const recipient of [
      "08011111111",
      "2348011111111",
      "+2348011111111",
      "+234 801-111-1111",
      "080-1111-1111",
    ]) {
      const result = await provider.purchase(input(recipient))
      expect(result.kind).toBe("delivered")
      expect(result.ref).toBe(`req-${recipient}`)
      expect(scenario(result)).toBe("success")
    }
  })

  test("fails a number that is not a sandbox scenario", async () => {
    const result = await new MockProvider().purchase(input("08031234567"))
    expect(result.kind).toBe("failed")
    expect(scenario(result)).toBe("failed")
  })

  test("keeps the pending, timeout, empty, and unexpected numbers pending", async () => {
    const provider = new MockProvider()
    const cases = [
      ["201000000000", "pending"],
      ["300000000000", "timeout"],
      ["400000000000", "no-response"],
      ["500000000000", "unexpected"],
    ] as const
    for (const [recipient, expected] of cases) {
      const purchased = await provider.purchase(input(recipient))
      expect(purchased.kind).toBe("pending")
      expect(scenario(purchased)).toBe(expected)
      const requeried = await provider.requery(purchased.ref)
      expect(requeried.kind).toBe("pending")
      expect(scenario(requeried)).toBe(expected)
    }
  })

  test("walks an override array from pending to delivered and then sticks", async () => {
    const provider = new MockProvider({
      outcomes: { "08022222222": ["pending", "delivered"] },
    })
    const purchased = await provider.purchase(input("08022222222"))
    expect(purchased.kind).toBe("pending")
    expect(scenario(purchased)).toBe("override")
    expect((await provider.requery(purchased.ref)).kind).toBe("delivered")
    expect((await provider.requery(purchased.ref)).kind).toBe("delivered")
  })

  test("requery of an unknown request id stays pending", async () => {
    const result = await new MockProvider().requery("never-purchased")
    expect(result).toEqual({
      kind: "pending",
      ref: "never-purchased",
      raw: {
        provider: "mock",
        requestId: "never-purchased",
        reason: "unknown-request",
      },
    })
  })

  test("rejects a bad amount or a data purchase without a variation code", async () => {
    const provider = new MockProvider()
    await expect(
      provider.purchase(input("08011111111", { amountNgn: 0 }))
    ).rejects.toThrow(/amountNgn/)
    await expect(
      provider.purchase(input("08011111111", { amountNgn: 10.5 }))
    ).rejects.toThrow(/amountNgn/)
    await expect(
      provider.purchase(input("08011111111", { product: "data" }))
    ).rejects.toThrow(/variationCode/)
  })
})

function input(
  recipient: string,
  overrides: Partial<PurchaseInput> = {}
): PurchaseInput {
  return {
    requestId: `req-${recipient}`,
    product: "airtime",
    network: "mtn",
    recipient,
    amountNgn: 100,
    ...overrides,
  }
}

function scenario(result: PurchaseResult): unknown {
  if (typeof result.raw !== "object" || result.raw === null) return undefined
  if (!("scenario" in result.raw)) return undefined
  return result.raw.scenario
}
