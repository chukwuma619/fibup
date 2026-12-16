"use client"

import { useEffect, useState } from "react"
import QRCode from "qrcode"

import { Skeleton } from "@/components/ui/skeleton"

type QrResult =
  | { value: string; status: "ok"; svg: string }
  | { value: string; status: "error" }

export function InvoiceQrCode({
  value,
  label = "Fiber hold invoice QR code",
}: {
  value: string
  label?: string
}) {
  const [result, setResult] = useState<QrResult | null>(null)

  useEffect(() => {
    let cancelled = false
    void QRCode.toString(value, {
      type: "svg",
      margin: 1,
      width: 208,
      color: {
        dark: "#111814",
        light: "#ffffff",
      },
    })
      .then((markup) => {
        if (!cancelled) setResult({ value, status: "ok", svg: markup })
      })
      .catch(() => {
        if (!cancelled) setResult({ value, status: "error" })
      })
    return () => {
      cancelled = true
    }
  }, [value])

  if (result === null || result.value !== value) {
    return <Skeleton className="size-52 rounded-2xl" />
  }

  if (result.status === "error") {
    return (
      <div
        role="img"
        aria-label={label}
        className="flex size-52 items-center justify-center rounded-2xl border border-dashed bg-muted/40 p-4 text-center text-xs text-muted-foreground"
      >
        QR unavailable — copy the invoice string to pay.
      </div>
    )
  }

  return (
    <div
      role="img"
      aria-label={label}
      className="flex size-52 items-center justify-center overflow-hidden rounded-2xl border bg-white p-2.5 shadow-xs [&>svg]:size-full"
      dangerouslySetInnerHTML={{ __html: result.svg }}
    />
  )
}
