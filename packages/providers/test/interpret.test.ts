import { describe, expect, test } from "bun:test"

import { ProviderError } from "../src/errors.ts"
import { readVtpass } from "../src/interpret.ts"

const REQUEST_ID = "202612071230abc"

function processed(status: string, purchasedCode = "") {
  return {
    code: "000",
    content: {
      transactions: {
        status,
        transactionId: "tx-1",
      },
    },
    purchased_code: purchasedCode,
  }
}

describe("readVtpass", () => {
  test("reads a delivered airtime purchase and keeps an empty token off the result", () => {
    const reading = readVtpass(processed("delivered"), REQUEST_ID)
    expect(reading).toEqual({
      kind: "result",
      result: { status: "delivered", requestId: REQUEST_ID, ref: "tx-1" },
    })
  })

  test("keeps a meter token from a delivered bill", () => {
    const reading = readVtpass(
      processed("delivered", "1234-5678-9012"),
      REQUEST_ID
    )
    expect(reading.kind === "result" && reading.result.token).toBe(
      "1234-5678-9012"
    )
  })

  test("treats processing codes as pending and 014 as a duplicate request id", () => {
    expect(readVtpass({ code: "099" }, REQUEST_ID)).toMatchObject({
      result: { status: "pending" },
    })
    expect(readVtpass({ code: "016" }, REQUEST_ID)).toMatchObject({
      result: { status: "failed", ref: REQUEST_ID },
    })
    expect(readVtpass({ code: "014" }, REQUEST_ID)).toEqual({
      kind: "duplicate",
    })
  })

  test("treats an undocumented code as pending and a shapeless body as unexpected", () => {
    expect(readVtpass({ code: "055" }, REQUEST_ID)).toMatchObject({
      result: { status: "pending" },
    })
    expect(() => readVtpass(["nope"], REQUEST_ID)).toThrow(ProviderError)
  })
})
