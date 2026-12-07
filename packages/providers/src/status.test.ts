import { describe, expect, test } from "bun:test"

import { mapVtpassResponse } from "./status.js"

const REQUEST_ID = "202612071830abc"

describe("mapVtpassResponse", () => {
  test("maps 000 delivered, pending, failed, and reversed", () => {
    expect(
      mapVtpassResponse(processed("delivered", "tx-1"), REQUEST_ID)
    ).toEqual({
      kind: "delivered",
      ref: "tx-1",
      raw: processed("delivered", "tx-1"),
    })
    expect(mapVtpassResponse(processed("pending"), REQUEST_ID).kind).toBe(
      "pending"
    )
    expect(mapVtpassResponse(processed("initiated"), REQUEST_ID).kind).toBe(
      "pending"
    )
    expect(mapVtpassResponse(processed("failed"), REQUEST_ID).kind).toBe(
      "failed"
    )

    const reversed = processed("reversed", "tx-rev")
    const result = mapVtpassResponse(reversed, REQUEST_ID)
    expect(result.kind).toBe("failed")
    expect(result.ref).toBe("tx-rev")
    expect(result.raw).toEqual(reversed)
  })

  test("maps 099 and 015 to pending and keeps the request id as ref", () => {
    const processing = { code: "099" }
    const unknown = { code: "015" }
    expect(mapVtpassResponse(processing, REQUEST_ID)).toEqual({
      kind: "pending",
      ref: REQUEST_ID,
      raw: processing,
    })
    expect(mapVtpassResponse(unknown, REQUEST_ID)).toEqual({
      kind: "pending",
      ref: REQUEST_ID,
      raw: unknown,
    })
  })

  test("maps a direct 014 to pending", () => {
    expect(mapVtpassResponse({ code: "014" }, REQUEST_ID).kind).toBe("pending")
  })

  test("maps garbage, unknown codes, and a missing status to pending", () => {
    expect(mapVtpassResponse(null, REQUEST_ID).kind).toBe("pending")
    expect(mapVtpassResponse("nope", REQUEST_ID).kind).toBe("pending")
    expect(mapVtpassResponse({}, REQUEST_ID).kind).toBe("pending")
    expect(mapVtpassResponse({ code: "016" }, REQUEST_ID).kind).toBe("pending")
    expect(mapVtpassResponse({ code: "091" }, REQUEST_ID).kind).toBe("pending")
    expect(mapVtpassResponse({ code: "000" }, REQUEST_ID).kind).toBe("pending")
    expect(
      mapVtpassResponse(
        { code: "000", content: { transactions: { status: "weird" } } },
        REQUEST_ID
      ).kind
    ).toBe("pending")
    expect(
      mapVtpassResponse(
        {
          code: "000",
          content: {
            transactions: { status: "delivered", transactionId: " " },
          },
        },
        REQUEST_ID
      ).ref
    ).toBe(REQUEST_ID)
  })
})

function processed(status: string, transactionId?: string): unknown {
  return {
    code: "000",
    content: {
      transactions: {
        status,
        ...(transactionId === undefined ? {} : { transactionId }),
      },
    },
  }
}
