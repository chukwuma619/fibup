const SUFFIX_PATTERN = /^[a-zA-Z0-9]{1,20}$/
const REQUEST_ID_PATTERN = /^\d{12}[a-zA-Z0-9]{1,20}$/
const DATE_PARTS = ["year", "month", "day", "hour", "minute"] as const

// Africa/Lagos wall clock. Date#getHours and toISOString are the wrong zone.
const lagosFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Lagos",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

export function createRequestId(
  suffix: string,
  now: Date = new Date()
): string {
  if (!SUFFIX_PATTERN.test(suffix)) {
    throw new Error("suffix must be 1-20 letters or digits")
  }
  return lagosPrefix(now) + suffix
}

export function isValidRequestId(
  requestId: string,
  now: Date = new Date()
): boolean {
  if (!validDate(now)) return false
  if (typeof requestId !== "string" || !REQUEST_ID_PATTERN.test(requestId)) {
    return false
  }
  return requestId.slice(0, 12) === lagosPrefix(now)
}

function lagosPrefix(now: Date): string {
  if (!validDate(now)) {
    throw new Error("now is an invalid date")
  }

  const parts = lagosFormat.formatToParts(now)
  let prefix = ""
  for (const type of DATE_PARTS) {
    const value = parts.find((part) => part.type === type)?.value
    if (value === undefined || !/^\d{2,4}$/.test(value)) {
      throw new Error(`Africa/Lagos ${type} was not available`)
    }
    prefix += value
  }

  if (!/^\d{12}$/.test(prefix)) {
    throw new Error("Africa/Lagos prefix must be 12 digits")
  }
  return prefix
}

function validDate(now: Date): boolean {
  return now instanceof Date && !Number.isNaN(now.getTime())
}
