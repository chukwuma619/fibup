import { sql } from "drizzle-orm"

import { getDb, getNodeLiquidity, latestPriceTick } from "@workspace/db/web"
import { MAX_TICK_AGE_MS } from "@workspace/pricing"

export const dynamic = "force-dynamic"

export async function GET(): Promise<Response> {
  const now = new Date()
  try {
    await getDb().execute(sql`SELECT 1`)
    const [tick, liquidity] = await Promise.all([
      latestPriceTick(),
      getNodeLiquidity("CKB"),
    ])
    const tickAgeMs =
      tick === null ? null : now.getTime() - tick.fetchedAt.getTime()
    const tickFresh = tickAgeMs !== null && tickAgeMs <= MAX_TICK_AGE_MS
    return Response.json({
      ok: true,
      db: "connected",
      tickFresh,
      tickAgeMs,
      liquidityReadyChannels: liquidity?.readyChannels ?? null,
      now: now.toISOString(),
    })
  } catch (error) {
    return Response.json(
      {
        ok: false,
        db: "error",
        error: error instanceof Error ? error.message : "Health check failed",
      },
      { status: 503 }
    )
  }
}
