import { getDb } from "../client.ts"
import { requiredRow, toNodeLiquidity } from "../mappers.ts"
import { nodeLiquidity, type FiberAsset } from "../schema/index.ts"
import type { NodeLiquidity } from "../types.ts"

export { getNodeLiquidity } from "../web/liquidity.ts"

export async function upsertNodeLiquidity(input: {
  asset: FiberAsset
  maxInboundShannons: bigint
  totalInboundShannons: bigint
  totalOutboundShannons: bigint
  readyChannels: number
  checkedAt: Date
}): Promise<NodeLiquidity> {
  const rows = await getDb()
    .insert(nodeLiquidity)
    .values({
      asset: input.asset,
      maxInboundShannons: input.maxInboundShannons,
      totalInboundShannons: input.totalInboundShannons,
      totalOutboundShannons: input.totalOutboundShannons,
      readyChannels: input.readyChannels,
      checkedAt: input.checkedAt,
      updatedAt: input.checkedAt,
    })
    .onConflictDoUpdate({
      target: nodeLiquidity.asset,
      set: {
        maxInboundShannons: input.maxInboundShannons,
        totalInboundShannons: input.totalInboundShannons,
        totalOutboundShannons: input.totalOutboundShannons,
        readyChannels: input.readyChannels,
        checkedAt: input.checkedAt,
        updatedAt: input.checkedAt,
      },
    })
    .returning()
  return toNodeLiquidity(
    requiredRow(rows[0], "node liquidity upsert returned no row")
  )
}
