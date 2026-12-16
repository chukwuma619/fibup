"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"

import { authClient } from "@/lib/auth-client"

export function SessionBootstrap({ hasSession }: { hasSession: boolean }) {
  const router = useRouter()
  const started = useRef(false)

  useEffect(() => {
    if (hasSession) {
      started.current = false
      return
    }
    if (started.current) return
    started.current = true
    void authClient.signIn
      .anonymous()
      .then((res) => {
        if (!res.error) {
          router.refresh()
        }
      })
      .catch(() => {
        started.current = false
      })
  }, [hasSession, router])

  return null
}
