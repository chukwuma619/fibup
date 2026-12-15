import { cache } from "react"
import { headers } from "next/headers"

import { auth, type Session } from "./auth"

export type ServerUser = Session["user"]

export const getServerSession = cache(async (): Promise<Session | null> => {
  try {
    return await auth.api.getSession({
      headers: await headers(),
    })
  } catch {
    return null
  }
})
