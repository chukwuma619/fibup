import { eq } from "drizzle-orm"

import { getDb } from "../client.ts"
import { toNodeLiquidity } from "../mappers.ts"
import { nodeLiquidity, type FiberAsset } from "../schema/index.ts"
import type { NodeLiquidity } from "../types.ts"

export async function getNodeLiquidity(
  asset: FiberAsset = "CKB"
): Promise<NodeLiquidity | null> {
  const rows = await getDb()
    .select()
    .from(nodeLiquidity)
    .where(eq(nodeLiquidity.asset, asset))
    .limit(1)
  const row = rows[0]
  return row === undefined ? null : toNodeLiquidity(row)
}
