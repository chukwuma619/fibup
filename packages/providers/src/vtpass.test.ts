import { describe, expect, test } from "bun:test"

import type { PurchaseInput } from "./types.js"
import { VtpassProvider } from "./vtpass.js"

const API_KEY = "AK_test_api_key_value"
const PUBLIC_KEY = "PK_test_public_key_value"
const SECRET_KEY = "SK_test_secret_key_value"
const REQUEST_ID = "202612071830abc"

const delivered = {
  code: "000",
  content: {
    transactions: {
      status: "delivered",
      transactionId: "tx-delivered",
    },
  },
  response_description: "TRANSACTION SUCCESSFUL",
}

describe("VtpassProvider", () => {
  test("posts airtime to the sandbox with secret-key auth", async () => {
    let calls = 0
    const provider = new VtpassProvider({
      ...credentials(),
      fetch: async (url, init) => {
        expect(String(url)).toBe("https://sandbox.vtpass.com/api/pay")
        expect(init?.method).toBe("POST")
        expect(header(init, "api-key")).toBe(API_KEY)
        expect(header(init, "secret-key")).toBe(SECRET_KEY)
        expect(header(init, "public-key")).toBe(null)
        expect(header(init, "Content-Type")).toBe("application/json")
        expect(header(init, "Accept")).toBe("application/json")
        expect(init?.signal).toBeInstanceOf(AbortSignal)
        expect(JSON.parse(String(init?.body))).toEqual({
          request_id: REQUEST_ID,
          serviceID: "mtn",
          amount: 100,
          phone: "08011111111",
        })
        calls += 1
        return jsonResponse(delivered)
      },
    })

    const result = await provider.purchase(airtime("mtn"))
    expect(calls).toBe(1)
    expect(result).toEqual({
      kind: "delivered",
      ref: "tx-delivered",
      raw: delivered,
    })
    expect(JSON.stringify(result.raw).includes(SECRET_KEY)).toBe(false)
    expect(JSON.stringify(result.raw).includes(API_KEY)).toBe(false)
    expect(JSON.stringify(result.raw).includes(PUBLIC_KEY)).toBe(false)
  })

  test("posts data with variation_code and billersCode", async () => {
    const provider = new VtpassProvider({
      ...credentials(),
      fetch: async (_url, init) => {
        expect(JSON.parse(String(init?.body))).toEqual({
          request_id: REQUEST_ID,
          serviceID: "mtn-data",
          billersCode: "08011111111",
          variation_code: "mtn-10mb-100",
          amount: 100,
          phone: "08011111111",
        })
        return jsonResponse(delivered)
      },
    })
    const result = await provider.purchase({
      ...airtime("mtn"),
      product: "data",
      variationCode: "mtn-10mb-100",
    })
    expect(result.kind).toBe("delivered")
  })

  test("uses the documented service ids, including 9mobile as etisalat", async () => {
    const cases = [
      ["airtime", "mtn", "mtn"],
      ["airtime", "airtel", "airtel"],
      ["airtime", "glo", "glo"],
      ["airtime", "etisalat", "etisalat"],
      ["data", "mtn", "mtn-data"],
      ["data", "airtel", "airtel-data"],
      ["data", "glo", "glo-data"],
      ["data", "etisalat", "etisalat-data"],
    ] as const

    for (const [product, network, serviceID] of cases) {
      let seen = ""
      const provider = new VtpassProvider({
        ...credentials(),
        fetch: async (_url, init) => {
          const body = JSON.parse(String(init?.body)) as { serviceID?: string }
          seen = body.serviceID ?? ""
          return jsonResponse(delivered)
        },
      })
      await provider.purchase({
        ...airtime(network),
        product,
        ...(product === "data" ? { variationCode: "bundle-1" } : {}),
      })
      expect(seen).toBe(serviceID)
    }
  })

  test("throws on missing variationCode before fetch", async () => {
    let calls = 0
    const provider = new VtpassProvider({
      ...credentials(),
      fetch: async () => {
        calls += 1
        return jsonResponse(delivered)
      },
    })
    await expect(
      provider.purchase({ ...airtime("mtn"), product: "data" })
    ).rejects.toThrow(/variationCode/)
    await expect(
      provider.purchase({ ...airtime("mtn"), amountNgn: 10.5 })
    ).rejects.toThrow(/amountNgn/)
    expect(calls).toBe(0)
  })

  test("requeries once when pay returns 014", async () => {
    const calls: string[] = []
    const provider = new VtpassProvider({
      ...credentials(),
      fetch: async (url, init) => {
        const path = String(url)
        calls.push(path)
        expect(init?.method).toBe("POST")
        expect(header(init, "secret-key")).toBe(SECRET_KEY)
        if (path.endsWith("/requery")) {
          expect(JSON.parse(String(init?.body))).toEqual({
            request_id: REQUEST_ID,
          })
          return jsonResponse(delivered)
        }
        return jsonResponse({ code: "014" })
      },
    })
    const result = await provider.purchase(airtime("mtn"))
    expect(calls).toEqual([
      "https://sandbox.vtpass.com/api/pay",
      "https://sandbox.vtpass.com/api/requery",
    ])
    expect(result.kind).toBe("delivered")
    expect(result.ref).toBe("tx-delivered")
  })

  test("does not requery a second time when requery also returns 014", async () => {
    let calls = 0
    const provider = new VtpassProvider({
      ...credentials(),
      fetch: async () => {
        calls += 1
        return jsonResponse({ code: "014" })
      },
    })
    const result = await provider.purchase(airtime("mtn"))
    expect(calls).toBe(2)
    expect(result.kind).toBe("pending")
  })

  test("treats a network throw or abort as pending", async () => {
    const network = new VtpassProvider({
      ...credentials(),
      fetch: async () => {
        throw new Error(`socket closed ${SECRET_KEY}`)
      },
    })
    const networkResult = await network.purchase(airtime("mtn"))
    expect(networkResult.kind).toBe("pending")
    expect(networkResult.ref).toBe(REQUEST_ID)
    expect(networkResult.raw).toEqual({ reason: "network", error: "Error" })
    expect(JSON.stringify(networkResult.raw).includes(SECRET_KEY)).toBe(false)

    const aborted = new VtpassProvider({
      ...credentials(),
      fetch: async () => {
        throw new DOMException("The operation was aborted", "TimeoutError")
      },
    })
    const abortedResult = await aborted.requery(REQUEST_ID)
    expect(abortedResult).toEqual({
      kind: "pending",
      ref: REQUEST_ID,
      raw: { reason: "timeout", error: "TimeoutError" },
    })
  })

  test("treats an unparseable body as pending", async () => {
    const provider = new VtpassProvider({
      ...credentials(),
      fetch: async () => new Response("not-json", { status: 200 }),
    })
    const result = await provider.purchase(airtime("mtn"))
    expect(result).toEqual({
      kind: "pending",
      ref: REQUEST_ID,
      raw: { reason: "unparseable" },
    })
  })

  test("treats HTTP 500 as pending", async () => {
    const provider = new VtpassProvider({
      ...credentials(),
      fetch: async () => new Response("nope", { status: 500 }),
    })
    const result = await provider.purchase(airtime("mtn"))
    expect(result).toEqual({
      kind: "pending",
      ref: REQUEST_ID,
      raw: { reason: "http", status: 500 },
    })
  })

  test("requery posts to /requery with secret-key auth", async () => {
    const provider = new VtpassProvider({
      ...credentials(),
      fetch: async (url, init) => {
        expect(String(url)).toBe("https://sandbox.vtpass.com/api/requery")
        expect(init?.method).toBe("POST")
        expect(header(init, "api-key")).toBe(API_KEY)
        expect(header(init, "secret-key")).toBe(SECRET_KEY)
        expect(header(init, "public-key")).toBe(null)
        expect(JSON.parse(String(init?.body))).toEqual({
          request_id: REQUEST_ID,
        })
        return jsonResponse({
          code: "000",
          content: { transactions: { status: "pending" } },
        })
      },
    })
    const result = await provider.requery(REQUEST_ID)
    expect(result.kind).toBe("pending")
    expect(result.ref).toBe(REQUEST_ID)
  })

  test("live base URL is opt-in and trailing slashes are removed", async () => {
    let seen = ""
    const provider = new VtpassProvider({
      ...credentials(),
      baseUrl: "https://vtpass.com/api/",
      fetch: async (url) => {
        seen = String(url)
        return jsonResponse(delivered)
      },
    })
    await provider.purchase(airtime("mtn"))
    expect(seen).toBe("https://vtpass.com/api/pay")
  })

  test("uses injected fetch and does not call global fetch", async () => {
    const original = globalThis.fetch
    globalThis.fetch = async () => {
      throw new Error("global fetch should not be called")
    }
    try {
      const provider = new VtpassProvider({
        ...credentials(),
        fetch: async () => jsonResponse(delivered),
      })
      const result = await provider.purchase(airtime("mtn"))
      expect(result.kind).toBe("delivered")
    } finally {
      globalThis.fetch = original
    }
  })

  test("redacts keys echoed in a response body and omits them from errors", async () => {
    const provider = new VtpassProvider({
      ...credentials(),
      fetch: async () =>
        jsonResponse({
          code: "000",
          content: {
            transactions: {
              status: "delivered",
              transactionId: "tx-delivered",
              note: SECRET_KEY,
            },
          },
        }),
    })
    const result = await provider.purchase(airtime("mtn"))
    expect(JSON.stringify(result.raw).includes(SECRET_KEY)).toBe(false)
    expect(JSON.stringify(result.raw).includes("[redacted]")).toBe(true)

    try {
      new VtpassProvider({
        apiKey: " ",
        publicKey: PUBLIC_KEY,
        secretKey: SECRET_KEY,
      })
      throw new Error("expected constructor to throw")
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === "expected constructor to throw"
      ) {
        throw error
      }
      expect(error instanceof Error).toBe(true)
      if (error instanceof Error) {
        expect(error.message.includes(SECRET_KEY)).toBe(false)
        expect(error.message.includes(PUBLIC_KEY)).toBe(false)
        expect(error.message.includes(API_KEY)).toBe(false)
      }
    }
  })
})

function credentials(): {
  apiKey: string
  publicKey: string
  secretKey: string
} {
  return {
    apiKey: API_KEY,
    publicKey: PUBLIC_KEY,
    secretKey: SECRET_KEY,
  }
}

function airtime(network: PurchaseInput["network"]): PurchaseInput {
  return {
    requestId: REQUEST_ID,
    product: "airtime",
    network,
    recipient: "08011111111",
    amountNgn: 100,
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

function header(init: RequestInit | undefined, name: string): string | null {
  return new Headers(init?.headers).get(name)
}
