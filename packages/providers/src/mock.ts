import { networkCountry } from "./catalog.ts"
import { fulfillDemo } from "./demo.ts"
import { ProviderError } from "./errors.ts"
import { normalizeTopup, sameTopup } from "./purchase.ts"
import {
  assertPurchaseRequestId,
  assertRequeryRequestId,
} from "./request-id.ts"
import {
  SANDBOX_NO_RESPONSE_PHONE,
  SANDBOX_PENDING_PHONE,
  SANDBOX_POSTPAID_METER,
  SANDBOX_PREPAID_METER,
  SANDBOX_SMARTCARD,
  SANDBOX_SUCCESS_PHONE,
  SANDBOX_TIMEOUT_PHONE,
  SANDBOX_UNEXPECTED_PHONE,
  isNetworkForProduct,
  type Provider,
  type TopupRequest,
  type TopupResult,
  type TopupStatus,
  type VerifyRecipientRequest,
  type VerifyRecipientResult,
} from "./types.ts"

export type MockProviderOptions = {
  now?: () => Date
  resolveRequest?: (requestId: string) => Promise<TopupRequest | null>
}

/**
 * Fibup's own fulfillment provider. It never calls a telco or biller.
 * Preset phones, meters, and smartcards return deterministic dummy results
 * so a real Fiber hold invoice can settle or refund on testnet.
 * A stored purchase is replayed by requery, including timeout and empty body.
 */
const MAX_CACHED_PURCHASES = 1000

export class MockProvider implements Provider {
  readonly name = "mock" as const
  private readonly purchases = new Map<string, TopupRequest>()
  private readonly now: () => Date
  private readonly resolveRequest?: (
    requestId: string
  ) => Promise<TopupRequest | null>

  constructor(nowOrOptions: (() => Date) | MockProviderOptions = {}) {
    if (typeof nowOrOptions === "function") {
      this.now = nowOrOptions
    } else {
      this.now = nowOrOptions.now ?? (() => new Date())
      this.resolveRequest = nowOrOptions.resolveRequest
    }
  }

  async purchase(request: TopupRequest): Promise<TopupResult> {
    const requestId = assertPurchaseRequestId(request.requestId, this.now())
    const normalized = normalizeTopup({ ...request, requestId })
    let existing = this.purchases.get(requestId)
    if (existing === undefined && this.resolveRequest !== undefined) {
      const recovered = await this.resolveRequest(requestId)
      if (recovered !== null) {
        existing = normalizeTopup({ ...recovered, requestId })
        this.cachePurchase(requestId, existing)
      }
    }
    if (existing !== undefined) {
      if (!sameTopup(existing, normalized)) {
        throw new ProviderError(
          "request id was already used for a different purchase",
          "invalid"
        )
      }
      return this.finish(existing)
    }
    this.cachePurchase(requestId, normalized)
    return this.finish(normalized)
  }

  async requery(requestId: string): Promise<TopupResult> {
    const id = assertRequeryRequestId(requestId)
    let existing = this.purchases.get(id)
    if (existing === undefined && this.resolveRequest !== undefined) {
      const recovered = await this.resolveRequest(id)
      if (recovered !== null) {
        existing = normalizeTopup({ ...recovered, requestId: id })
        this.cachePurchase(id, existing)
      }
    }
    if (existing === undefined) {
      throw new ProviderError("request id is unknown", "invalid")
    }
    return this.finish(existing)
  }

  private cachePurchase(requestId: string, request: TopupRequest): void {
    if (
      !this.purchases.has(requestId) &&
      this.purchases.size >= MAX_CACHED_PURCHASES
    ) {
      const oldestKey = this.purchases.keys().next().value
      if (oldestKey !== undefined) {
        this.purchases.delete(oldestKey)
      }
    }
    this.purchases.set(requestId, request)
  }

  async verifyRecipient(
    request: VerifyRecipientRequest
  ): Promise<VerifyRecipientResult> {
    if (request.product !== "electricity" && request.product !== "tv") {
      throw new ProviderError(
        "recipient verification is only supported for electricity and tv",
        "invalid"
      )
    }
    if (!isNetworkForProduct(request.product, request.network)) {
      throw new ProviderError(
        `${request.network} is not valid for ${request.product}`,
        "invalid"
      )
    }
    const inferredCountry = networkCountry(request.network)
    const country =
      request.country?.trim().toLowerCase() ||
      (inferredCountry === "global" ? "ng" : inferredCountry)
    const billersCode = request.recipient.trim()
    if (!/^\d{10,16}$/.test(billersCode)) {
      throw new ProviderError("recipient must be 10 to 16 digits", "invalid")
    }
    if (request.product === "electricity") {
      const electricityProfile = electricitySandboxProfile(country)
      if (billersCode === SANDBOX_PREPAID_METER) {
        if (request.variationCode === "postpaid") {
          return {
            valid: false,
            message:
              "This sandbox meter is prepaid (switch to Prepaid or use 1010101010101)",
          }
        }
        return {
          valid: true,
          customerName: electricityProfile.prepaid.customerName,
          address: electricityProfile.prepaid.address,
          meterType: "PREPAID",
        }
      }
      if (billersCode === SANDBOX_POSTPAID_METER) {
        if (request.variationCode === "prepaid") {
          return {
            valid: false,
            message:
              "This sandbox meter is postpaid (switch to Postpaid or use 1111111111111)",
          }
        }
        return {
          valid: true,
          customerName: electricityProfile.postpaid.customerName,
          address: electricityProfile.postpaid.address,
          meterType: "POSTPAID",
        }
      }
      return {
        valid: false,
        message: "Unknown sandbox meter (try 1111111111111 or 1010101010101)",
      }
    }
    if (billersCode === SANDBOX_SMARTCARD) {
      return tvSandboxProfile(country, request.network)
    }
    return {
      valid: false,
      message: "Unknown sandbox smartcard (try 1212121212)",
    }
  }

  private finish(request: TopupRequest): TopupResult {
    const status = sandboxStatus(request)
    if (typeof status !== "string") {
      throw new ProviderError(status.message, status.code)
    }
    const base: TopupResult = {
      status,
      requestId: request.requestId,
      ref: `mock:${request.requestId}`,
    }
    if (status === "delivered") {
      const artifact = fulfillDemo({
        product: request.product,
        brand: request.network,
        planLabel: request.variationCode ?? request.product,
        recipient: request.recipient,
        amount: request.amount,
        currency: request.currency,
        seed: request.requestId,
      })
      base.token =
        artifact.voucherCode ??
        artifact.meterToken ??
        artifact.confirmationCode ??
        artifact.esimActivation?.activationCode
    }
    return base
  }
}

function sandboxStatus(
  request: TopupRequest
):
  | TopupStatus
  | { code: "timeout" | "no_response" | "unexpected"; message: string } {
  if (request.product === "electricity") {
    if (request.variationCode === "prepaid") {
      return request.recipient === SANDBOX_PREPAID_METER
        ? "delivered"
        : "failed"
    }
    if (request.variationCode === "postpaid") {
      return request.recipient === SANDBOX_POSTPAID_METER
        ? "delivered"
        : "failed"
    }
    if (
      request.recipient === SANDBOX_PREPAID_METER ||
      request.recipient === SANDBOX_POSTPAID_METER
    ) {
      return "delivered"
    }
    return "failed"
  }
  if (request.product === "tv") {
    return request.recipient === SANDBOX_SMARTCARD ? "delivered" : "failed"
  }
  if (request.product === "esim" || request.product === "gift-card") {
    return "delivered"
  }
  switch (request.recipient) {
    case SANDBOX_SUCCESS_PHONE:
      return "delivered"
    case SANDBOX_PENDING_PHONE:
      return "pending"
    case SANDBOX_TIMEOUT_PHONE:
      return { code: "timeout", message: "fulfillment request timed out" }
    case SANDBOX_NO_RESPONSE_PHONE:
      return {
        code: "no_response",
        message: "fulfillment returned no response",
      }
    case SANDBOX_UNEXPECTED_PHONE:
      return {
        code: "unexpected",
        message: "fulfillment response did not match the expected shape",
      }
    default:
      return "failed"
  }
}

function electricitySandboxProfile(country: string): {
  prepaid: { customerName: string; address: string }
  postpaid: { customerName: string; address: string }
} {
  switch (country) {
    case "gh":
      return {
        prepaid: {
          customerName: "KWAME MENSAH (SANDBOX)",
          address: "18 Independence Ave, Osu, Accra",
        },
        postpaid: {
          customerName: "AKOSUA BOATENG (SANDBOX)",
          address: "7 Liberation Rd, Airport Residential, Accra",
        },
      }
    case "ke":
      return {
        prepaid: {
          customerName: "WANJIKU KAMAU (SANDBOX)",
          address: "12 Kenyatta Ave, Kilimani, Nairobi",
        },
        postpaid: {
          customerName: "BRIAN OTIENO (SANDBOX)",
          address: "45 Waiyaki Way, Westlands, Nairobi",
        },
      }
    default:
      return {
        prepaid: {
          customerName: "ADEBISI OLUMIDE (SANDBOX)",
          address: "14 Adeola Odeku St, Victoria Island, Lagos",
        },
        postpaid: {
          customerName: "CHINEDU OKAFOR (SANDBOX)",
          address: "22 Ahmadu Bello Way, Victoria Island, Lagos",
        },
      }
  }
}

function tvSandboxProfile(
  country: string,
  network: string
): VerifyRecipientResult {
  switch (country) {
    case "gh":
      return {
        valid: true,
        customerName: "KOFI ASANTE (SANDBOX)",
        currentBouquet: "DStv Compact (GH)",
      }
    case "ke":
      return {
        valid: true,
        customerName: "AMINA HASSAN (SANDBOX)",
        currentBouquet:
          network === "gotv" || network === "gotv-kenya"
            ? "GOtv Plus (KE)"
            : "DStv Compact (KE)",
      }
    case "gb":
      return {
        valid: true,
        customerName: "OLIVER SMITH (SANDBOX)",
        currentBouquet: "Sky Entertainment",
      }
    case "fr":
      return {
        valid: true,
        customerName: "CAMILLE LAURENT (SANDBOX)",
        currentBouquet: "Canal+ Sport",
      }
    default: {
      const bouquetByNetwork: Record<string, string> = {
        dstv: "DStv Yanga",
        gotv: "GOtv Jolli",
        startimes: "StarTimes Basic",
        showmax: "Showmax Entertainment",
      }
      return {
        valid: true,
        customerName: "ZAINAB BELLO (SANDBOX)",
        currentBouquet: bouquetByNetwork[network] ?? "DStv Yanga",
      }
    }
  }
}
