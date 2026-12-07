import { describe, expect, test } from "bun:test"

import { lagosRequestId } from "../src/request-id.ts"
import type { TopupRequest } from "../src/types.ts"
import { VTPASS_SANDBOX_URL, VtpassProvider } from "../src/vtpass.ts"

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

function delivered(requestId: string) {
  return {
    code: "000",
    content: {
      transactions: { status: "delivered", transactionId: "tx-9" },
    },
    requestId,
    purchased_code: "",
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

describe("VtpassProvider", () => {
  test("pays airtime with the secret key and no public key", async () => {
    const requests: { url: string; init?: RequestInit }[] = []
    const vtpass = provider(async (url, init) => {
      requests.push({ url, init })
      const body = JSON.parse(String(init?.body)) as { request_id: string }
      return jsonResponse(delivered(body.request_id))
    })

    const result = await vtpass.purchase(airtime("air"))
    expect(result).toEqual({
      status: "delivered",
      requestId: lagosRequestId(NOW, "air"),
      ref: "tx-9",
    })
    expect(requests).toHaveLength(1)
    expect(requests[0]?.url).toBe(`${VTPASS_SANDBOX_URL}/pay`)
    const headers = new Headers(requests[0]?.init?.headers)
    expect(headers.get("api-key")).toBe(API_KEY)
    expect(headers.get("secret-key")).toBe(SECRET)
    expect(headers.get("public-key")).toBeNull()
    const body = JSON.parse(String(requests[0]?.init?.body)) as Record<
      string,
      unknown
    >
    expect(body).toEqual({
      request_id: lagosRequestId(NOW, "air"),
      serviceID: "airtel",
      amount: 100,
      phone: "08011111111",
    })
  })

  test("requeries once when pay says the request id already exists", async () => {
    const paths: string[] = []
    const vtpass = provider(async (url) => {
      paths.push(url)
      if (url.endsWith("/pay")) return jsonResponse({ code: "014" })
      return jsonResponse(delivered(lagosRequestId(NOW, "dup")))
    })

    const result = await vtpass.purchase(airtime("dup"))
    expect(result.status).toBe("delivered")
    expect(paths).toEqual([
      `${VTPASS_SANDBOX_URL}/pay`,
      `${VTPASS_SANDBOX_URL}/requery`,
    ])
  })

  test("sends a data variation on the network data service", async () => {
    let body: Record<string, unknown> = {}
    const vtpass = provider(async (_url, init) => {
      body = JSON.parse(String(init?.body)) as Record<string, unknown>
      return jsonResponse(delivered(String(body.request_id)))
    })

    await vtpass.purchase({
      product: "data",
      network: "mtn",
      recipient: "08011111111",
      amountNgn: 100,
      variationCode: "mtn-10mb-100",
      requestId: lagosRequestId(NOW, "data"),
    })
    expect(body.serviceID).toBe("mtn-data")
    expect(body.variation_code).toBe("mtn-10mb-100")
    expect(body.billersCode).toBe("08011111111")
  })

  test("redacts keys from an upstream error and reports an empty body", async () => {
    const leaking = provider(async () => jsonResponse(SECRET, 500))
    await expect(leaking.purchase(airtime("leak"))).rejects.toMatchObject({
      code: "upstream",
      message: expect.not.stringContaining(SECRET) as unknown,
    })

    const empty = provider(async () => new Response("", { status: 200 }))
    await expect(empty.purchase(airtime("empty"))).rejects.toMatchObject({
      code: "no_response",
    })
  })

  test("reports an aborted request as a timeout", async () => {
    const vtpass = provider(async () => {
      throw new DOMException("The operation was aborted", "AbortError")
    })
    await expect(vtpass.purchase(airtime("abort"))).rejects.toMatchObject({
      code: "timeout",
    })
  })
})
