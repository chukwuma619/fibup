import { updateUserFiberPubkey } from "@workspace/db/web"

import { errorResponse } from "@/lib/orders-api"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function PATCH(request: Request): Promise<Response> {
  const session = await getServerSession()
  if (session === null) {
    return Response.json({ error: "Sign in required" }, { status: 401 })
  }
  try {
    const body = (await request.json()) as Record<string, unknown>
    const fiberPubkey = await updateUserFiberPubkey(
      session.user.id,
      typeof body.fiberPubkey === "string" ? body.fiberPubkey : ""
    )
    return Response.json({ fiberPubkey })
  } catch (error) {
    return errorResponse(error)
  }
}
