import { ProviderError } from "./errors.ts"
import { normalizeTopup, sameTopup } from "./purchase.ts"
import {
  assertPurchaseRequestId,
  assertRequeryRequestId,
} from "./request-id.ts"
import {
  SANDBOX_NO_RESPONSE_PHONE,
  SANDBOX_PENDING_PHONE,
  SANDBOX_SUCCESS_PHONE,
  SANDBOX_TIMEOUT_PHONE,
  SANDBOX_UNEXPECTED_PHONE,
  type Provider,
  type TopupRequest,
  type TopupResult,
  type TopupStatus,
} from "./types.ts"

export type MockProviderOptions = {
  now?: () => Date
  resolveRequest?: (requestId: string) => Promise<TopupRequest | null>
}

/**
 * Deterministic stand-in for the VTpass sandbox phones.
 * A stored purchase is replayed by requery, including timeout and empty body.
 */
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
    const existing = this.purchases.get(requestId)
    if (existing !== undefined) {
      if (!sameTopup(existing, normalized)) {
        throw new ProviderError(
          "request id was already used for a different purchase",
          "invalid"
        )
      }
      return this.finish(existing)
    }
    this.purchases.set(requestId, normalized)
    return this.finish(normalized)
  }

  async requery(requestId: string): Promise<TopupResult> {
    const id = assertRequeryRequestId(requestId)
    let existing = this.purchases.get(id)
    if (existing === undefined && this.resolveRequest !== undefined) {
      const recovered = await this.resolveRequest(id)
      if (recovered !== null) {
        existing = normalizeTopup({ ...recovered, requestId: id })
        this.purchases.set(id, existing)
      }
    }
    if (existing === undefined) {
      throw new ProviderError("request id is unknown", "invalid")
    }
    return this.finish(existing)
  }

  private finish(request: TopupRequest): TopupResult {
    const status = sandboxStatus(request.recipient)
    if (typeof status !== "string") {
      throw new ProviderError(status.message, status.code)
    }
    return {
      status,
      requestId: request.requestId,
      ref: `mock:${request.requestId}`,
    }
  }
}

function sandboxStatus(
  recipient: string
):
  | TopupStatus
  | { code: "timeout" | "no_response" | "unexpected"; message: string } {
  switch (recipient) {
    case SANDBOX_SUCCESS_PHONE:
      return "delivered"
    case SANDBOX_PENDING_PHONE:
      return "pending"
    case SANDBOX_TIMEOUT_PHONE:
      return { code: "timeout", message: "VTpass request timed out" }
    case SANDBOX_NO_RESPONSE_PHONE:
      return { code: "no_response", message: "VTpass returned no response" }
    case SANDBOX_UNEXPECTED_PHONE:
      return {
        code: "unexpected",
        message: "VTpass response did not match the documented shape",
      }
    default:
      return "failed"
  }
}
