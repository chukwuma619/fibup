import {
  freshPriceTick,
  getNodeLiquidity,
  latestPriceTick,
} from "@workspace/db/web"

import {
  NO_STORE_HEADERS,
  activeProvider,
  isDemoBuyerEnabled,
} from "@/lib/orders-api"
import { serializeNodeLiquidity, serializePriceTick } from "@/lib/serialize"

export const dynamic = "force-dynamic"

export async function GET(): Promise<Response> {
  const now = new Date()
  try {
    const [freshTick, latestTick, liquidity] = await Promise.all([
      freshPriceTick(now),
      latestPriceTick(),
      getNodeLiquidity("CKB"),
    ])
    return Response.json(
      {
        fresh: freshTick !== null,
        tick:
          (freshTick ?? latestTick)
            ? serializePriceTick((freshTick ?? latestTick)!)
            : null,
        liquidity: liquidity ? serializeNodeLiquidity(liquidity) : null,
        demoBuyerEnabled: isDemoBuyerEnabled(),
        provider: activeProvider(),
        serverTime: now.toISOString(),
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (error) {
    console.error("[market] load failed:", error)
    return Response.json(
      {
        error: "Failed to load market data",
      },
      { status: 503, headers: NO_STORE_HEADERS }
    )
  }
}
