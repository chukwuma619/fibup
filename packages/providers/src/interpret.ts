import { ProviderError } from "./errors.ts"
import type { TopupResult, TopupStatus } from "./types.ts"

export type VtpassReading =
  { kind: "result"; result: TopupResult } | { kind: "duplicate" }

/**
 * Reads a VTpass pay or requery body.
 * Code 014 means the request id was already used, so the caller requeries.
 * Any code outside the documented failure list stays pending, which is the
 * VTpass rule for an unclear response.
 */
export function readVtpass(body: unknown, requestId: string): VtpassReading {
  if (!isRecord(body)) {
    throw new ProviderError(
      "VTpass response did not match the documented shape",
      "unexpected"
    )
  }
  const code = responseCode(body.code)
  if (code === null) {
    throw new ProviderError(
      "VTpass response did not match the documented shape",
      "unexpected"
    )
  }
  switch (code) {
    case "000":
      return { kind: "result", result: processed(body, requestId) }
    case "001":
    case "044":
    case "083":
    case "089":
    case "099":
      return { kind: "result", result: outcome("pending", body, requestId) }
    case "014":
      return { kind: "duplicate" }
    case "010":
    case "011":
    case "012":
    case "013":
    case "015":
    case "016":
    case "017":
    case "018":
    case "019":
    case "020":
    case "021":
    case "022":
    case "023":
    case "024":
    case "025":
    case "026":
    case "027":
    case "028":
    case "030":
    case "031":
    case "032":
    case "034":
    case "035":
    case "040":
    case "085":
    case "087":
    case "091":
      return { kind: "result", result: outcome("failed", body, requestId) }
    default:
      return { kind: "result", result: outcome("pending", body, requestId) }
  }
}

function processed(
  body: Record<string, unknown>,
  requestId: string
): TopupResult {
  const status = transactionStatus(body)
  const result = outcome(status, body, requestId)
  if (status !== "delivered") return result
  const token = purchasedCode(body)
  return token === undefined ? result : { ...result, token }
}

function outcome(
  status: TopupStatus,
  body: Record<string, unknown>,
  requestId: string
): TopupResult {
  return {
    status,
    requestId,
    ref: transactionRef(body, requestId),
  }
}

function transactionStatus(body: Record<string, unknown>): TopupStatus {
  const transactions = transactionsOf(body)
  const status = transactions?.status
  if (typeof status !== "string") return "pending"
  switch (status.trim().toLowerCase()) {
    case "delivered":
      return "delivered"
    case "failed":
    case "reversed":
      return "failed"
    case "pending":
    case "initiated":
      return "pending"
    default:
      return "pending"
  }
}

function transactionRef(
  body: Record<string, unknown>,
  requestId: string
): string {
  const id = transactionsOf(body)?.transactionId
  if (typeof id === "string" && id.trim().length > 0) return id.trim()
  if (typeof id === "number" && Number.isFinite(id)) return String(id)
  return requestId
}

function purchasedCode(body: Record<string, unknown>): string | undefined {
  const candidates = [
    body.purchased_code,
    body.mainToken,
    body.Token,
    body.token,
  ]
  for (const value of candidates) {
    if (typeof value !== "string") continue
    const trimmed = value
      .trim()
      .replace(/^Token\s*:\s*/i, "")
      .trim()
    if (trimmed.length > 0) return trimmed
  }
  return undefined
}

function transactionsOf(
  body: Record<string, unknown>
): Record<string, unknown> | null {
  const content = body.content
  if (!isRecord(content)) return null
  const transactions = content.transactions
  return isRecord(transactions) ? transactions : null
}

function responseCode(value: unknown): string | null {
  if (typeof value === "string" && /^\d{3}$/.test(value)) return value
  if (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 999
  ) {
    return value.toString().padStart(3, "0")
  }
  return null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
