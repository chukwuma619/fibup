import {
  freshPriceTick,
  getNodeLiquidity,
  latestPriceTick,
  listSavedRecipients,
} from "@workspace/db/web"

import { CheckoutFlow } from "@/components/checkout/checkout-flow"
import { activeProvider, isDemoBuyerEnabled } from "@/lib/orders-api"
import {
  serializeNodeLiquidity,
  serializePriceTick,
  serializeSavedRecipient,
} from "@/lib/serialize"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{
    product?: string
    network?: string
    recipient?: string
    variation?: string
    amount?: string
  }>
}) {
  const [query, session, freshTick, latestTick, liquidity] = await Promise.all([
    searchParams,
    getServerSession(),
    freshPriceTick(new Date()),
    latestPriceTick(),
    getNodeLiquidity("CKB"),
  ])
  const recipients = session ? await listSavedRecipients(session.user.id) : []
  const displayTick = freshTick ?? latestTick

  return (
    <CheckoutFlow
      initialTick={displayTick ? serializePriceTick(displayTick) : null}
      initialLiquidity={liquidity ? serializeNodeLiquidity(liquidity) : null}
      initialRecipients={recipients.map(serializeSavedRecipient)}
      demoBuyerEnabled={isDemoBuyerEnabled()}
      providerMode={activeProvider()}
      prefill={query}
    />
  )
}
