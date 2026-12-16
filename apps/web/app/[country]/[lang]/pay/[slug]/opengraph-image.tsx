import { ImageResponse } from "next/og"
import { fromMinorUnits } from "@workspace/pricing"
import { getPayRequestBySlug } from "@workspace/db/web"

import { formatMoneyPrecise, isCurrency, isLanguage } from "@/lib/markets"
import { brandLabelForOrder, productDisplayName } from "@/lib/store-catalog"

export const alt = "Fibup Pay-for-Me Request"

export const size = {
  width: 1200,
  height: 630,
}

export const contentType = "image/png"

function clampNote(note: string, maxLen = 100): string {
  const trimmed = note.trim()
  if (trimmed.length <= maxLen) return trimmed
  return `${trimmed.slice(0, maxLen - 1)}…`
}

function maskRecipient(raw: string): string {
  const trimmed = raw.trim()
  const atIndex = trimmed.indexOf("@")
  if (atIndex > 0) {
    const local = trimmed.slice(0, atIndex)
    const domain = trimmed.slice(atIndex)
    return `${local.slice(0, 2)}***${domain}`
  }
  if (trimmed.length <= 6) return "***"
  return `${trimmed.slice(0, 4)}***${trimmed.slice(-4)}`
}

export default async function PayRequestOgImage({
  params,
}: {
  params: Promise<{ slug: string; lang: string }>
}) {
  const { slug, lang } = await params
  const language = isLanguage(lang) ? lang : "en"
  let found: Awaited<ReturnType<typeof getPayRequestBySlug>>
  try {
    found = await getPayRequestBySlug(slug)
  } catch {
    found = null
  }
  const req = found?.request

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#0d1612",
        color: "#f4fbf7",
        padding: "56px",
        fontFamily: "sans-serif",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 30,
            fontWeight: 700,
            color: "#34d399",
          }}
        >
          Fibup · Pay-for-Me over Fiber
        </div>
        <div style={{ display: "flex", fontSize: 22, color: "#9ca3af" }}>
          Pay-on-Delivery · Auto-Refund Guarantee
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
        <div style={{ display: "flex", fontSize: 56, fontWeight: 700 }}>
          {req
            ? `${req.requesterName} needs ${formatMoneyPrecise(fromMinorUnits(req.amountMinor), isCurrency(req.currency) ? req.currency : "NGN", language)}`
            : "Fibup Family Top-Up Request"}
        </div>
        <div style={{ display: "flex", fontSize: 32, color: "#d1fae5" }}>
          {req
            ? `${brandLabelForOrder(req.product, req.network, req.currency)} · ${productDisplayName(req.product)} · ${maskRecipient(req.recipient)}`
            : "Airtime, Data, Electricity & TV"}
        </div>
        {req?.note ? (
          <div style={{ display: "flex", fontSize: 26, color: "#9ca3af" }}>
            {`“${clampNote(req.note)}”`}
          </div>
        ) : null}
      </div>

      <div style={{ display: "flex", fontSize: 22, color: "#6ee7b7" }}>
        Fiber hold invoice settles only after delivery confirms · Preimage proof
        on receipt
      </div>
    </div>,
    size
  )
}
