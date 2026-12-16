import { cache } from "react"
import { headers } from "next/headers"

import { getAuth, type Session } from "./auth"

export type ServerUser = Session["user"]

export const getServerSession = cache(async (): Promise<Session | null> => {
  try {
    return await getAuth().api.getSession({
      headers: await headers(),
    })
  } catch (error) {
    console.error("[session] getServerSession failed:", error)
    return null
  }
})
