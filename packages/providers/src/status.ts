import type { PurchaseResult } from "./types.js"

export function mapVtpassResponse(
  body: unknown,
  requestId: string
): PurchaseResult {
  const ref = providerRef(body, requestId)
  if (readVtpassCode(body) !== "000") {
    // 014 is not final. The adapter requeries; a direct map stays pending.
    return { kind: "pending", ref, raw: body }
  }

  switch (transactionStatus(body)) {
    case "delivered":
      return { kind: "delivered", ref, raw: body }
    case "initiated":
    case "pending":
      return { kind: "pending", ref, raw: body }
    case "failed":
    case "reversed":
      return { kind: "failed", ref, raw: body }
    default:
      return { kind: "pending", ref, raw: body }
  }
}

export function readVtpassCode(body: unknown): string | undefined {
  if (!isRecord(body) || typeof body.code !== "string") return undefined
  const code = body.code.trim()
  return code === "" ? undefined : code
}

function providerRef(body: unknown, requestId: string): string {
  const transactionId = transactions(body)?.transactionId
  if (typeof transactionId !== "string") return requestId
  return transactionId.trim() === "" ? requestId : transactionId
}

function transactionStatus(body: unknown): string | undefined {
  const status = transactions(body)?.status
  if (typeof status !== "string") return undefined
  const trimmed = status.trim().toLowerCase()
  return trimmed === "" ? undefined : trimmed
}

function transactions(body: unknown): Record<string, unknown> | undefined {
  if (!isRecord(body) || !isRecord(body.content)) return undefined
  const tx = body.content.transactions
  return isRecord(tx) ? tx : undefined
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
