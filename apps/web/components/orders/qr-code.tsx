"use client"

import { useEffect, useState } from "react"
import QRCode from "qrcode"

import { Skeleton } from "@/components/ui/skeleton"

export function InvoiceQrCode({
  value,
  label = "Fiber hold invoice QR code",
}: {
  value: string
  label?: string
}) {
  const [svg, setSvg] = useState<string | null>(null)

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
    }).then((markup) => {
      if (!cancelled) setSvg(markup)
    })
    return () => {
      cancelled = true
    }
  }, [value])

  if (svg === null) {
    return <Skeleton className="size-52 rounded-2xl" />
  }

  return (
    <div
      aria-label={label}
      className="flex size-52 items-center justify-center overflow-hidden rounded-2xl border bg-white p-2.5 shadow-xs [&>svg]:size-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}
