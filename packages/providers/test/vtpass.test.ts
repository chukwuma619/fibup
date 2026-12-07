import { describe, expect, test } from "bun:test"

import {
  VTPASS_SANDBOX_URL,
  VtpassProvider,
  lagosRequestId,
  readVtpass,
  type TopupRequest,
} from "../src/index.ts"

const NOW = new Date("2026-12-07T11:30:00.000Z")
const SECRET = "SK_super_secret_value"
const API_KEY = "AK_api_key_value"

function airtime(suffix: string): TopupRequest {
  return {
    product: "airtime",
    network: "airtel",
    recipient: "08011111111",
    amountNgn: 100,
    requestId: lagosRequestId(NOW, suffix),
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}

function delivered(
  requestId: string,
  status = "delivered",
  purchasedCode = ""
) {
  return {
    code: "000",
    content: {
      transactions: { status, transactionId: "tx-9" },
    },
    requestId,
    purchased_code: purchasedCode,
  }
}

function provider(
  fetchImpl: (url: string, init?: RequestInit) => Promise<Response>
) {
  return new VtpassProvider(
    { apiKey: API_KEY, publicKey: "PK_public_key_value", secretKey: SECRET },
    { fetchImpl, now: () => NOW }
  )
}

describe("vtpass", () => {
  test("readVtpass maps delivered (+ token), reversed, 083/099 pending, 016 failed, and 014 duplicate", () => {
    const id = lagosRequestId(NOW, "parse")
    expect(readVtpass(delivered(id, "delivered", "1234-5678"), id)).toEqual({
      kind: "result",
      result: {
        status: "delivered",
        requestId: id,
        ref: "tx-9",
        token: "1234-5678",
      },
    })
    expect(readVtpass(delivered(id, "reversed"), id)).toEqual({
      kind: "result",
      result: { status: "failed", requestId: id, ref: "tx-9" },
    })
    expect(readVtpass({ code: "083" }, id)).toMatchObject({
      result: { status: "pending" },
    })
    expect(readVtpass({ code: "099" }, id)).toMatchObject({
      result: { status: "pending" },
    })
    expect(readVtpass({ code: "016" }, id)).toMatchObject({
      result: { status: "failed", ref: id },
    })
    expect(readVtpass({ code: "014" }, id)).toEqual({ kind: "duplicate" })
  })

  test("sends secret-key without public-key, requeries once on 014, and redacts secrets", async () => {
    const calls: { url: string; init?: RequestInit }[] = []
    const vtpass = provider(async (url, init) => {
      calls.push({ url, init })
      if (url.endsWith("/pay")) return jsonResponse({ code: "014" })
      return jsonResponse(delivered(lagosRequestId(NOW, "dup")))
    })

    const result = await vtpass.purchase(airtime("dup"))
    expect(result.status).toBe("delivered")
    expect(calls.map((c) => c.url)).toEqual([
      `${VTPASS_SANDBOX_URL}/pay`,
      `${VTPASS_SANDBOX_URL}/requery`,
    ])
    const headers = new Headers(calls[0]?.init?.headers)
    expect(headers.get("api-key")).toBe(API_KEY)
    expect(headers.get("secret-key")).toBe(SECRET)
    expect(headers.get("public-key")).toBeNull()

    const leaking = provider(async () => jsonResponse(SECRET, 500))
    await expect(leaking.purchase(airtime("leak"))).rejects.toMatchObject({
      code: "upstream",
      message: expect.not.stringContaining(SECRET) as unknown,
    })
  })

  test("attaches an AbortSignal and reports aborts/timeouts as timeout", async () => {
    let seenSignal: AbortSignal | undefined
    const vtpass = new VtpassProvider(
      { apiKey: API_KEY, publicKey: "PK_public_key_value", secretKey: SECRET },
      {
        now: () => NOW,
        timeoutMs: 2_500,
        fetchImpl: async (_url, init) => {
          seenSignal = init?.signal ?? undefined
          throw new DOMException("The operation was aborted", "AbortError")
        },
      }
    )

    await expect(vtpass.purchase(airtime("abort"))).rejects.toMatchObject({
      code: "timeout",
    })
    expect(seenSignal).toBeDefined()
  })

  test("extracts electricity meter tokens and verifies recipients", async () => {
    const id = lagosRequestId(NOW, "elec")
    expect(
      readVtpass(
        {
          code: "000",
          content: {
            transactions: { status: "delivered", transactionId: "tx-elec" },
          },
          purchased_code: "Token : 1234-5678-9012-3456-7890",
        },
        id
      )
    ).toEqual({
      kind: "result",
      result: {
        status: "delivered",
        requestId: id,
        ref: "tx-elec",
        token: "1234-5678-9012-3456-7890",
      },
    })

    const vtpass = provider(async (url, init) => {
      expect(url).toBe(`${VTPASS_SANDBOX_URL}/merchant-verify`)
      expect(JSON.parse(String(init?.body))).toEqual({
        billersCode: "1111111111111",
        serviceID: "ikeja-electric",
        type: "prepaid",
      })
      return jsonResponse({
        code: "000",
        content: {
          Customer_Name: "Test Customer",
          Address: "14 Adeola Odeku St",
          Meter_Type: "PREPAID",
        },
      })
    })
    await expect(
      vtpass.verifyRecipient({
        product: "electricity",
        network: "ikeja-electric",
        recipient: "1111111111111",
        variationCode: "prepaid",
      })
    ).resolves.toEqual({
      valid: true,
      customerName: "Test Customer",
      address: "14 Adeola Odeku St",
      meterType: "PREPAID",
      currentBouquet: undefined,
    })
  })
})
