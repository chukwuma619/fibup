import { deleteSavedRecipient } from "@workspace/db/web"

import { NO_STORE_HEADERS, errorResponse } from "@/lib/orders-api"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const session = await getServerSession()
    if (session === null) {
      return Response.json(
        { error: "Session required" },
        { status: 401, headers: NO_STORE_HEADERS }
      )
    }
    const { id } = await context.params
    const removed = await deleteSavedRecipient(id, session.user.id)
    if (!removed) {
      return Response.json(
        { error: "Recipient not found" },
        { status: 404, headers: NO_STORE_HEADERS }
      )
    }
    return Response.json({ ok: true }, { headers: NO_STORE_HEADERS })
  } catch (error) {
    return errorResponse(error)
  }
}
