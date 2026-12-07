import { describe, expect, test } from "bun:test"

import { ProviderError } from "../src/errors.ts"
import { assertPurchaseRequestId, lagosRequestId } from "../src/request-id.ts"

const NOW = new Date("2026-12-07T11:30:00.000Z")

describe("lagos request ids", () => {
  test("stamps Africa/Lagos year, month, day, hour, and minute", () => {
    expect(lagosRequestId(NOW, "abc")).toBe("202612071230abc")
  })

  test("rejects a purchase id from a previous Lagos date", () => {
    const yesterday = lagosRequestId(
      new Date("2026-12-06T11:30:00.000Z"),
      "abc"
    )
    expect(() => assertPurchaseRequestId(yesterday, NOW)).toThrow(ProviderError)
  })
})
