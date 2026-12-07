import { ProviderError } from "./errors.ts"
import { readVtpass } from "./interpret.ts"
import { normalizeTopup, serviceId } from "./purchase.ts"
import { redactSecrets } from "./redact.ts"
import {
  assertPurchaseRequestId,
  assertRequeryRequestId,
} from "./request-id.ts"
import {
  SANDBOX_SUCCESS_PHONE,
  isNetworkForProduct,
  type Provider,
  type TopupRequest,
  type TopupResult,
  type VerifyRecipientRequest,
  type VerifyRecipientResult,
} from "./types.ts"

export const VTPASS_SANDBOX_URL = "https://sandbox.vtpass.com/api"
const DEFAULT_VTPASS_TIMEOUT_MS = 15_000

export type ProviderFetch = (
  url: string,
  init?: RequestInit
) => Promise<Response>

export type VtpassKeys = {
  apiKey: string
  publicKey: string
  secretKey: string
}

export class VtpassProvider implements Provider {
  readonly name = "vtpass" as const
  private readonly apiKey: string
  private readonly publicKey: string
  private readonly secretKey: string
  private readonly baseUrl: string
  private readonly fetchImpl: ProviderFetch
  private readonly now: () => Date
  private readonly timeoutMs: number

  constructor(
    keys: VtpassKeys,
    options: {
      baseUrl?: string
      fetchImpl?: ProviderFetch
      now?: () => Date
      timeoutMs?: number
    } = {}
  ) {
    this.apiKey = requiredKey(keys.apiKey, "apiKey")
    this.publicKey = requiredKey(keys.publicKey, "publicKey")
    this.secretKey = requiredKey(keys.secretKey, "secretKey")
    this.baseUrl = trimBase(options.baseUrl ?? VTPASS_SANDBOX_URL)
    this.fetchImpl = options.fetchImpl ?? fetch
    this.now = options.now ?? (() => new Date())
    const timeoutMs = options.timeoutMs ?? DEFAULT_VTPASS_TIMEOUT_MS
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
      throw new ProviderError(
        "VTpass timeoutMs must be a positive integer",
        "invalid"
      )
    }
    this.timeoutMs = timeoutMs
  }

  async purchase(request: TopupRequest): Promise<TopupResult> {
    const requestId = assertPurchaseRequestId(request.requestId, this.now())
    const normalized = normalizeTopup({ ...request, requestId })
    const body = await this.post("/pay", payBody(normalized))
    const reading = this.read(body, requestId)
    if (reading.kind === "duplicate") return this.requery(requestId)
    return reading.result
  }

  async requery(requestId: string): Promise<TopupResult> {
    const id = assertRequeryRequestId(requestId)
    const body = await this.post("/requery", { request_id: id })
    const reading = this.read(body, id)
    if (reading.kind === "duplicate") {
      return { status: "pending", requestId: id, ref: id }
    }
    return reading.result
  }

  async verifyRecipient(
    request: VerifyRecipientRequest
  ): Promise<VerifyRecipientResult> {
    if (!isNetworkForProduct(request.product, request.network)) {
      throw new ProviderError(
        `${request.network} is not valid for ${request.product}`,
        "invalid"
      )
    }
    const billersCode = request.recipient.trim()
    if (!/^\d{10,16}$/.test(billersCode)) {
      throw new ProviderError("recipient must be 10 to 16 digits", "invalid")
    }
    const payload: Record<string, string | number> = {
      billersCode,
      serviceID: request.network,
    }
    if (
      request.product === "electricity" &&
      (request.variationCode === "prepaid" ||
        request.variationCode === "postpaid")
    ) {
      payload.type = request.variationCode
    }
    const body = await this.post("/merchant-verify", payload)
    return readVerifyResult(body)
  }

  private read(body: unknown, requestId: string) {
    try {
      return readVtpass(body, requestId)
    } catch (error) {
      if (error instanceof ProviderError) {
        throw new ProviderError(this.redact(error.message), error.code)
      }
      throw error
    }
  }

  private async post(
    path: string,
    body: Record<string, string | number>
  ): Promise<unknown> {
    let response: Response
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "api-key": this.apiKey,
          "secret-key": this.secretKey,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      })
    } catch (error) {
      if (isTimeout(error)) {
        throw new ProviderError("VTpass request timed out", "timeout")
      }
      const message =
        error instanceof Error ? error.message : "VTpass request failed"
      throw new ProviderError(this.redact(message), "upstream")
    }

    const text = await response.text()
    if (!response.ok) {
      throw new ProviderError(
        this.redact(
          `VTpass returned HTTP ${response.status}: ${text.slice(0, 180)}`
        ),
        "upstream"
      )
    }
    if (text.trim().length === 0) {
      throw new ProviderError("VTpass returned no response", "no_response")
    }
    try {
      return JSON.parse(text) as unknown
    } catch {
      throw new ProviderError(
        this.redact(
          `VTpass returned an unexpected response: ${text.slice(0, 180)}`
        ),
        "unexpected"
      )
    }
  }

  private redact(text: string): string {
    return redactSecrets(text, [this.apiKey, this.publicKey, this.secretKey])
  }
}

function readVerifyResult(body: unknown): VerifyRecipientResult {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ProviderError(
      "VTpass verification response did not match the documented shape",
      "unexpected"
    )
  }
  const record = body as Record<string, unknown>
  const content =
    typeof record.content === "object" &&
    record.content !== null &&
    !Array.isArray(record.content)
      ? (record.content as Record<string, unknown>)
      : null
  if (content === null) {
    return { valid: false, message: "Verification failed" }
  }
  if (typeof content.error === "string" && content.error.trim().length > 0) {
    return { valid: false, message: content.error.trim() }
  }
  const customerName = readOptionalString(content.Customer_Name)
  if (customerName === undefined) {
    return { valid: false, message: "Recipient could not be verified" }
  }
  return {
    valid: true,
    customerName,
    address: readOptionalString(content.Address),
    meterType: readOptionalString(content.Meter_Type),
    currentBouquet: readOptionalString(content.Current_Bouquet),
  }
}

function readOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  return trimmed.length === 0 ? undefined : trimmed
}

function payBody(request: TopupRequest): Record<string, string | number> {
  const contactPhone =
    request.product === "electricity" || request.product === "tv"
      ? SANDBOX_SUCCESS_PHONE
      : request.recipient
  const body: Record<string, string | number> = {
    request_id: request.requestId,
    serviceID: serviceId(request),
    amount: request.amountNgn,
    phone: contactPhone,
  }
  if (
    request.product === "data" ||
    request.product === "electricity" ||
    request.product === "tv"
  ) {
    const variation = request.variationCode
    if (variation === undefined) {
      throw new ProviderError(
        `${request.product} purchases require a variationCode`,
        "invalid"
      )
    }
    body.billersCode = request.recipient
    body.variation_code = variation
  }
  return body
}

function requiredKey(value: string, name: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ProviderError(`${name} is required`, "invalid")
  }
  return value.trim()
}

function trimBase(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "")
  if (trimmed.length === 0) {
    throw new ProviderError("VTpass base URL is required", "invalid")
  }
  return trimmed
}

function isTimeout(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  )
}
