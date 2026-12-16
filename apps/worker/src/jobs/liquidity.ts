import { getNodeLiquidity, upsertNodeLiquidity } from "@workspace/db/worker"
import {
  FiberClient,
  FiberRpcError,
  summarizeInboundLiquidity,
} from "@workspace/fiber"

import {
  nextRefreshBackoffAt,
  type RefreshScheduleState,
} from "../lib/backoff.ts"

export const DEFAULT_LIQUIDITY_INTERVAL_MS = 30_000

export type LiquidityRefreshResult = {
  status: "cached" | "stored" | "error"
  error?: string
}

export async function refreshLiquidity(input: {
  fiber: FiberClient
  now?: Date
  minIntervalMs?: number
  state?: RefreshScheduleState
}): Promise<LiquidityRefreshResult> {
  const now = input.now ?? new Date()
  const nowMs = now.getTime()
  const minIntervalMs = input.minIntervalMs ?? DEFAULT_LIQUIDITY_INTERVAL_MS
  const { state } = input
  if (state !== undefined && nowMs < state.nextRefreshAtMs) {
    return { status: "cached" }
  }

  const current = await getNodeLiquidity("CKB")
  if (current !== null) {
    const age = nowMs - current.checkedAt.getTime()
    if (age >= 0 && age < minIntervalMs) {
      if (state !== undefined) {
        state.consecutiveFailures = 0
        state.nextRefreshAtMs = current.checkedAt.getTime() + minIntervalMs
      }
      return { status: "cached" }
    }
  }

  try {
    const channels = await input.fiber.listChannels()
    const summary = summarizeInboundLiquidity(channels)
    await upsertNodeLiquidity({
      asset: "CKB",
      maxInboundShannons: summary.maxInbound,
      totalInboundShannons: summary.totalInbound,
      totalOutboundShannons: summary.totalOutbound,
      readyChannels: summary.readyChannels,
      checkedAt: now,
    })
    if (state !== undefined) {
      state.consecutiveFailures = 0
      state.nextRefreshAtMs = nowMs + minIntervalMs
    }
    return { status: "stored" }
  } catch (error) {
    if (state !== undefined) {
      state.consecutiveFailures += 1
      state.nextRefreshAtMs = nextRefreshBackoffAt(
        state.consecutiveFailures,
        now
      ).getTime()
    }
    if (
      !(error instanceof FiberRpcError) &&
      !(error instanceof TypeError) &&
      !(error instanceof DOMException)
    ) {
      throw error
    }
    return {
      status: "error",
      error: error instanceof Error ? error.message : "liquidity check failed",
    }
  }
}
