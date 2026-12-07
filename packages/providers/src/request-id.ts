import { ProviderError } from "./errors.ts"

/** Africa/Lagos is UTC+1 and does not observe daylight saving. */
const LAGOS_OFFSET_MS = 60 * 60 * 1000

export function lagosRequestId(now: Date, suffix = ""): string {
  const cleaned = suffix.trim()
  if (cleaned !== "" && !/^[A-Za-z0-9]+$/.test(cleaned)) {
    throw new ProviderError("request id suffix must be alphanumeric", "invalid")
  }
  if (cleaned.length > 24) {
    throw new ProviderError("request id suffix is too long", "invalid")
  }
  return lagosStamp(validDate(now)) + cleaned
}

export function newRequestId(now: Date = new Date()): string {
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  const suffix = [...bytes]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
  return lagosRequestId(now, suffix)
}

/** A purchase id must start with today's Lagos date. */
export function assertPurchaseRequestId(requestId: string, now: Date): string {
  const id = assertRequestIdShape(requestId)
  const today = lagosStamp(validDate(now)).slice(0, 8)
  if (id.slice(0, 8) !== today) {
    throw new ProviderError(
      "request id must start with today's Africa/Lagos date",
      "invalid"
    )
  }
  return id
}

/** A requery id can be from earlier in the day. */
export function assertRequeryRequestId(requestId: string): string {
  return assertRequestIdShape(requestId)
}

function assertRequestIdShape(requestId: string): string {
  const id = requestId.trim()
  if (!/^\d{12}[A-Za-z0-9]*$/.test(id)) {
    throw new ProviderError(
      "request id must be at least 12 digits in YYYYMMDDHHmm form",
      "invalid"
    )
  }
  return id
}

function lagosStamp(now: Date): string {
  const lagos = new Date(now.getTime() + LAGOS_OFFSET_MS)
  const year = lagos.getUTCFullYear().toString()
  const month = pad(lagos.getUTCMonth() + 1)
  const day = pad(lagos.getUTCDate())
  const hour = pad(lagos.getUTCHours())
  const minute = pad(lagos.getUTCMinutes())
  return `${year}${month}${day}${hour}${minute}`
}

function pad(value: number): string {
  return value.toString().padStart(2, "0")
}

function validDate(value: Date): Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new ProviderError("now must be a valid date", "invalid")
  }
  return value
}
