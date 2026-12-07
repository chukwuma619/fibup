import { headers } from "next/headers"

import { getAuth } from "./auth"

export type ServerUser = {
  id: string
  name: string
  email: string
  emailVerified: boolean
  isAnonymous: boolean
  fiberPubkey: string | null
}

export async function getServerSession(): Promise<{
  user: ServerUser
  sessionId: string
} | null> {
  try {
    const result = await getAuth().api.getSession({
      headers: await headers(),
    })
    if (!result?.user || !result?.session) return null
    const rawUser = result.user as Record<string, unknown>
    return {
      sessionId: result.session.id,
      user: {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email,
        emailVerified: Boolean(result.user.emailVerified),
        isAnonymous: Boolean(rawUser.isAnonymous),
        fiberPubkey:
          typeof rawUser.fiberPubkey === "string" ? rawUser.fiberPubkey : null,
      },
    }
  } catch {
    return null
  }
}
