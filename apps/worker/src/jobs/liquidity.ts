import { getNodeLiquidity, upsertNodeLiquidity } from "@workspace/db/worker"
import {
  FiberClient,
  FiberRpcError,
  summarizeInboundLiquidity,
} from "@workspace/fiber"

const DEFAULT_LIQUIDITY_INTERVAL_MS = 30_000

export type LiquidityRefreshResult = {
  status: "cached" | "stored" | "error"
  error?: string
}

export async function refreshLiquidity(input: {
  fiber: FiberClient
  now?: Date
  minIntervalMs?: number
}): Promise<LiquidityRefreshResult> {
  const now = input.now ?? new Date()
  const minIntervalMs = input.minIntervalMs ?? DEFAULT_LIQUIDITY_INTERVAL_MS
  const current = await getNodeLiquidity("CKB")
  if (
    current !== null &&
    now.getTime() - current.checkedAt.getTime() < minIntervalMs
  ) {
    return { status: "cached" }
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
    return { status: "stored" }
  } catch (error) {
    if (!(error instanceof FiberRpcError) && !(error instanceof TypeError)) {
      throw error
    }
    return {
      status: "error",
      error: error instanceof Error ? error.message : "liquidity check failed",
    }
  }
}
