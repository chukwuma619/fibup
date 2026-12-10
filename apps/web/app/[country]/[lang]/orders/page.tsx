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
  type SerializedOrder,
  type SerializedPayRequest,
  type SerializedSavedRecipient,
} from "@/lib/serialize"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export default async function OrdersHistoryPage() {
  const session = await getServerSession()
  let initialOrders: SerializedOrder[] = []
  let initialRecipients: SerializedSavedRecipient[] = []
  let initialPayRequests: SerializedPayRequest[] = []

  if (session !== null) {
    try {
      const [orders, recipients, payRequests] = await Promise.all([
        listOrdersForUser(session.user.id),
        listSavedRecipients(session.user.id),
        listPayRequestsForUser(session.user.id),
      ])
      initialOrders = orders.map(serializeOrder)
      initialRecipients = recipients.map(serializeSavedRecipient)
      initialPayRequests = payRequests.map(serializePayRequest)
    } catch {
      // Database may be unavailable in frontend-only mode; client orders still render.
    }
  }

  return (
    <HistoryView
      initialOrders={initialOrders}
      initialRecipients={initialRecipients}
      initialPayRequests={initialPayRequests}
      isAnonymous={session?.user.isAnonymous ?? true}
    />
  )
}
