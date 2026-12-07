import {
  listOrdersForUser,
  listPayRequestsForUser,
  listSavedRecipients,
} from "@workspace/db/web"

import { HistoryView } from "@/components/orders/history-view"
import {
  serializeOrder,
  serializePayRequest,
  serializeSavedRecipient,
} from "@/lib/serialize"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export default async function OrdersHistoryPage() {
  const session = await getServerSession()
  if (session === null) {
    return (
      <HistoryView
        initialOrders={[]}
        initialRecipients={[]}
        initialPayRequests={[]}
        isAnonymous={true}
      />
    )
  }
  const [orders, recipients, payRequests] = await Promise.all([
    listOrdersForUser(session.user.id),
    listSavedRecipients(session.user.id),
    listPayRequestsForUser(session.user.id),
  ])

  return (
    <HistoryView
      initialOrders={orders.map(serializeOrder)}
      initialRecipients={recipients.map(serializeSavedRecipient)}
      initialPayRequests={payRequests.map(serializePayRequest)}
      isAnonymous={session.user.isAnonymous}
    />
  )
}
