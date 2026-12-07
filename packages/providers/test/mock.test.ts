import { describe, expect, test } from "bun:test"

import { ProviderError } from "../src/errors.ts"
import { MockProvider } from "../src/mock.ts"
import { lagosRequestId } from "../src/request-id.ts"
import {
  SANDBOX_NO_RESPONSE_PHONE,
  SANDBOX_PENDING_PHONE,
  SANDBOX_SUCCESS_PHONE,
  SANDBOX_TIMEOUT_PHONE,
  SANDBOX_UNEXPECTED_PHONE,
  type TopupRequest,
} from "../src/types.ts"

const NOW = new Date("2026-12-07T11:30:00.000Z")

function request(recipient: string, suffix: string): TopupRequest {
  return {
    product: "airtime",
    network: "mtn",
    recipient,
    amountNgn: 100,
    requestId: lagosRequestId(NOW, suffix),
  }
}

describe("MockProvider", () => {
  const provider = new MockProvider(() => NOW)

  test("delivers the success phone and fails any other phone", async () => {
    const delivered = await provider.purchase(
      request(SANDBOX_SUCCESS_PHONE, "ok")
    )
    const failed = await provider.purchase(request("08099999999", "no"))

    expect(delivered.status).toBe("delivered")
    expect(delivered.ref).toBe(`mock:${delivered.requestId}`)
    expect(failed.status).toBe("failed")
  })

  test("keeps the pending phone pending across requery", async () => {
    const bought = await provider.purchase(
      request(SANDBOX_PENDING_PHONE, "wait")
    )
    const again = await provider.requery(bought.requestId)
    expect(bought.status).toBe("pending")
    expect(again).toEqual(bought)
  })

  test("replays timeout, empty body, and unexpected body", async () => {
    const timeout = request(SANDBOX_TIMEOUT_PHONE, "time")
    const empty = request(SANDBOX_NO_RESPONSE_PHONE, "empty")
    const unexpected = request(SANDBOX_UNEXPECTED_PHONE, "odd")

    await expect(provider.purchase(timeout)).rejects.toMatchObject({
      code: "timeout",
    })
    await expect(provider.requery(timeout.requestId)).rejects.toMatchObject({
      code: "timeout",
    })
    await expect(provider.purchase(empty)).rejects.toMatchObject({
      code: "no_response",
    })
    await expect(provider.purchase(unexpected)).rejects.toMatchObject({
      code: "unexpected",
    })
  })

  test("rejects a second purchase that reuses the request id for a different phone", async () => {
    const first = request(SANDBOX_SUCCESS_PHONE, "once")
    await provider.purchase(first)
    await expect(
      provider.purchase({ ...first, recipient: "08099999999" })
    ).rejects.toThrow(ProviderError)
  })
})
