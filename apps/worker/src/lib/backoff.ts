export const REQUERY_BASE_MS = 5_000
export const REQUERY_MAX_MS = 30_000
export const INVOICE_RETRY_MS = 5_000
export const REFRESH_BACKOFF_BASE_MS = 5_000
export const REFRESH_BACKOFF_MAX_MS = 60_000

export type RefreshScheduleState = {
  nextRefreshAtMs: number
  consecutiveFailures: number
}

export function createRefreshScheduleState(): RefreshScheduleState {
  return {
    nextRefreshAtMs: 0,
    consecutiveFailures: 0,
  }
}

export function nextRequeryAt(attemptCount: number, now: Date): Date {
  const safeAttempt = Math.max(0, Math.min(attemptCount, 10))
  const delay = Math.min(REQUERY_MAX_MS, REQUERY_BASE_MS * 2 ** safeAttempt)
  return new Date(now.getTime() + delay)
}

export function nextRefreshBackoffAt(
  consecutiveFailures: number,
  now: Date
): Date {
  const safeAttempt = Math.max(0, Math.min(consecutiveFailures - 1, 10))
  const delay = Math.min(
    REFRESH_BACKOFF_MAX_MS,
    REFRESH_BACKOFF_BASE_MS * 2 ** safeAttempt
  )
  return new Date(now.getTime() + delay)
}
