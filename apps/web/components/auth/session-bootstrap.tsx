"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"

import { authClient } from "@/lib/auth-client"

export function SessionBootstrap({ hasSession }: { hasSession: boolean }) {
  const router = useRouter()
  const started = useRef(false)

  useEffect(() => {
    if (hasSession || started.current) return
    started.current = true
    void authClient.signIn
      .anonymous()
      .then((res) => {
        if (!res.error) {
          router.refresh()
        }
      })
      .catch(() => {
        // Anonymous session bootstrap is best-effort; capability tokens still work.
      })
  }, [hasSession, router])

  return null
}
