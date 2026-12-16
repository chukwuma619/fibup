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

const MIDNIGHT_GRACE_MS = 5 * 60 * 1_000

/** A purchase id must start with today's Lagos date (with a 5m midnight rollover grace window). */
export function assertPurchaseRequestId(requestId: string, now: Date): string {
  const id = assertRequestIdShape(requestId)
  const validNow = validDate(now)
  const stamp = lagosStamp(validNow)
  const today = stamp.slice(0, 8)
  const idDate = id.slice(0, 8)
  if (idDate === today) {
    return id
  }
  const hhmm = Number(stamp.slice(8, 12))
  if (hhmm < 5) {
    const yesterday = lagosStamp(
      new Date(validNow.getTime() - MIDNIGHT_GRACE_MS)
    ).slice(0, 8)
    if (idDate === yesterday) {
      return id
    }
  }
  throw new ProviderError(
    "request id must start with today's Africa/Lagos date",
    "invalid"
  )
}

/** A requery id can be from earlier in the day. */
export function assertRequeryRequestId(requestId: string): string {
  return assertRequestIdShape(requestId)
}

function assertRequestIdShape(requestId: string): string {
  if (typeof requestId !== "string") {
    throw new ProviderError("request id must be a string", "invalid")
  }
  const id = requestId.trim()
  if (id.length > 64 || !/^\d{12}[A-Za-z0-9]*$/.test(id)) {
    throw new ProviderError(
      "request id must be at least 12 digits in YYYYMMDDHHmm form",
      "invalid"
    )
  }
  const month = Number(id.slice(4, 6))
  const day = Number(id.slice(6, 8))
  const hour = Number(id.slice(8, 10))
  const minute = Number(id.slice(10, 12))
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    throw new ProviderError(
      "request id must start with a valid YYYYMMDDHHmm timestamp",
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
