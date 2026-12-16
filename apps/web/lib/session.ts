import { headers } from "next/headers"

import { getAuth, type Session } from "./auth"

export type ServerUser = Session["user"]

export async function getServerSession(): Promise<Session | null> {
  try {
    return await getAuth().api.getSession({
      headers: await headers(),
    })
  } catch {
    return null
  }
}
