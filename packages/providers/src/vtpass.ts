import { readVtpassCode, mapVtpassResponse } from "./status.js"
import { assertPurchaseInput } from "./types.js"
import type {
  Network,
  Provider,
  PurchaseInput,
  PurchaseResult,
} from "./types.js"

export const DEFAULT_VTPASS_BASE_URL = "https://sandbox.vtpass.com/api"

const TIMEOUT_MS = 10_000

export type VtpassConfig = {
  baseUrl?: string
  apiKey: string
  publicKey: string
  secretKey: string
  fetch?: typeof fetch
  now?: () => Date
}

type CallResult =
  { type: "pending"; result: PurchaseResult } | { type: "json"; body: unknown }

export class VtpassProvider implements Provider {
  readonly #baseUrl: string
  readonly #apiKey: string
  readonly #publicKey: string
  readonly #secretKey: string
  readonly #fetchImpl: typeof fetch
  readonly #secrets: readonly string[]

  constructor(config: VtpassConfig) {
    this.#apiKey = requireCredential("apiKey", config.apiKey)
    this.#publicKey = requireCredential("publicKey", config.publicKey)
    this.#secretKey = requireCredential("secretKey", config.secretKey)
    this.#baseUrl = resolveBaseUrl(config.baseUrl)
    this.#fetchImpl =
      config.fetch ?? ((input, init) => globalThis.fetch(input, init))
    this.#secrets = [this.#apiKey, this.#publicKey, this.#secretKey].filter(
      (secret) => secret.length >= 8
    )
  }

  async purchase(input: PurchaseInput): Promise<PurchaseResult> {
    assertPurchaseInput(input)
    const called = await this.#call("pay", payBody(input), input.requestId)
    switch (called.type) {
      case "pending":
        return called.result
      case "json":
        if (readVtpassCode(called.body) === "014") {
          return this.requery(input.requestId)
        }
        return this.#fromBody(input.requestId, called.body)
      default: {
        const exhaustive: never = called
        return exhaustive
      }
    }
  }

  async requery(requestId: string): Promise<PurchaseResult> {
    if (typeof requestId !== "string" || requestId.trim() === "") {
      throw new Error("requestId is required")
    }
    const called = await this.#call(
      "requery",
      { request_id: requestId },
      requestId
    )
    switch (called.type) {
      case "pending":
        return called.result
      case "json":
        return this.#fromBody(requestId, called.body)
      default: {
        const exhaustive: never = called
        return exhaustive
      }
    }
  }

  async #call(
    path: "pay" | "requery",
    payload: Record<string, unknown>,
    requestId: string
  ): Promise<CallResult> {
    let response: Response
    try {
      response = await this.#fetchImpl(`${this.#baseUrl}/${path}`, {
        method: "POST",
        headers: this.#headers("POST"),
        body: JSON.stringify(payload),
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    } catch (error) {
      return {
        type: "pending",
        result: this.#pending(requestId, {
          reason: failureReason(error),
          error: thrownName(error),
        }),
      }
    }

    if (!response.ok) {
      return {
        type: "pending",
        result: this.#pending(requestId, {
          reason: "http",
          status: response.status,
        }),
      }
    }

    const body = await readJson(response)
    if (!body.parsed) {
      return {
        type: "pending",
        result: this.#pending(requestId, { reason: "unparseable" }),
      }
    }
    return { type: "json", body: body.value }
  }

  #fromBody(requestId: string, body: unknown): PurchaseResult {
    const result = mapVtpassResponse(body, requestId)
    return {
      kind: result.kind,
      ref: result.ref,
      raw: redactValue(result.raw, this.#secrets),
    }
  }

  #pending(requestId: string, raw: Record<string, unknown>): PurchaseResult {
    return {
      kind: "pending",
      ref: requestId,
      raw: redactValue(raw, this.#secrets),
    }
  }

  #headers(method: "GET" | "POST"): Record<string, string> {
    const headers: Record<string, string> = {
      "api-key": this.#apiKey,
      Accept: "application/json",
    }
    switch (method) {
      case "GET":
        headers["public-key"] = this.#publicKey
        return headers
      case "POST":
        headers["secret-key"] = this.#secretKey
        headers["Content-Type"] = "application/json"
        return headers
      default: {
        const exhaustive: never = method
        throw new Error(`unsupported method: ${String(exhaustive)}`)
      }
    }
  }
}

function requireCredential(
  name: "apiKey" | "publicKey" | "secretKey",
  value: string
): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${name} is required`)
  }
  return value
}

function resolveBaseUrl(baseUrl: string | undefined): string {
  if (baseUrl === undefined) return DEFAULT_VTPASS_BASE_URL
  if (typeof baseUrl !== "string") {
    throw new Error("baseUrl must be a string")
  }
  const trimmed = baseUrl.trim().replace(/\/+$/, "")
  if (trimmed === "") throw new Error("baseUrl is empty")
  return trimmed
}

// VTpass still calls 9mobile "etisalat" (etisalat / etisalat-data).
function serviceId(network: Network, data: boolean): string {
  let base: string
  switch (network) {
    case "mtn":
      base = "mtn"
      break
    case "airtel":
      base = "airtel"
      break
    case "glo":
      base = "glo"
      break
    case "etisalat":
      base = "etisalat"
      break
    default: {
      const exhaustive: never = network
      throw new Error(`unsupported network: ${String(exhaustive)}`)
    }
  }
  return data ? `${base}-data` : base
}

function payBody(input: PurchaseInput): Record<string, string | number> {
  const phone = input.recipient.trim()
  switch (input.product) {
    case "airtime":
      return {
        request_id: input.requestId,
        serviceID: serviceId(input.network, false),
        amount: input.amountNgn,
        phone,
      }
    case "data": {
      const variationCode = input.variationCode
      if (typeof variationCode !== "string" || variationCode.trim() === "") {
        throw new Error("variationCode is required for data")
      }
      return {
        request_id: input.requestId,
        serviceID: serviceId(input.network, true),
        billersCode: phone,
        variation_code: variationCode,
        amount: input.amountNgn,
        phone,
      }
    }
    default: {
      const exhaustive: never = input.product
      throw new Error(`unsupported product: ${String(exhaustive)}`)
    }
  }
}

function failureReason(error: unknown): "timeout" | "network" {
  if (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  ) {
    return "timeout"
  }
  return "network"
}

function thrownName(error: unknown): string {
  if (error instanceof Error && error.name.trim() !== "") return error.name
  return "Error"
}

async function readJson(
  response: Response
): Promise<{ parsed: true; value: unknown } | { parsed: false }> {
  let text: string
  try {
    text = await response.text()
  } catch {
    return { parsed: false }
  }
  if (text.trim() === "") return { parsed: false }
  try {
    return { parsed: true, value: JSON.parse(text) as unknown }
  } catch {
    return { parsed: false }
  }
}

function redactValue(value: unknown, secrets: readonly string[]): unknown {
  if (typeof value === "string") {
    return secrets.reduce(
      (current, secret) => current.split(secret).join("[redacted]"),
      value
    )
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, secrets))
  }
  if (isRecord(value)) {
    const redacted: Record<string, unknown> = {}
    for (const [key, inner] of Object.entries(value)) {
      const redactedKey = redactValue(key, secrets)
      redacted[typeof redactedKey === "string" ? redactedKey : key] =
        redactValue(inner, secrets)
    }
    return redacted
  }
  return value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
