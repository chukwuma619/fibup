import { deleteSavedRecipient } from "@workspace/db/web"

import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const session = await getServerSession()
  if (session === null) {
    return Response.json({ error: "Session required" }, { status: 401 })
  }
  const { id } = await context.params
  const removed = await deleteSavedRecipient(id, session.user.id)
  if (!removed) {
    return Response.json({ error: "Recipient not found" }, { status: 404 })
  }
  return Response.json({ ok: true })
}
