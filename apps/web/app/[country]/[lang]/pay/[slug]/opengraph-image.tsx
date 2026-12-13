import { ImageResponse } from "next/og"
import { getPayRequestBySlug } from "@workspace/db/web"
import { operatorLabel } from "@workspace/providers/catalog"

import { formatMoney, isCurrency, isLanguage } from "@/lib/markets"

export const size = {
  width: 1200,
  height: 630,
}

export const contentType = "image/png"

export default async function PayRequestOgImage({
  params,
}: {
  params: Promise<{ slug: string; lang: string }>
}) {
  const { slug, lang } = await params
  const language = isLanguage(lang) ? lang : "en"
  const found = await getPayRequestBySlug(slug)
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
        <div style={{ fontSize: 30, fontWeight: 700, color: "#34d399" }}>
          Fibup · Pay-for-Me over Fiber
        </div>
        <div style={{ fontSize: 22, color: "#9ca3af" }}>
          Pay-on-Delivery · Auto-Refund Guarantee
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
        <div style={{ fontSize: 56, fontWeight: 700 }}>
          {req
            ? `${req.requesterName} needs ${formatMoney(req.amount, isCurrency(req.currency) ? req.currency : "NGN", language)}`
            : "Fibup Family Top-Up Request"}
        </div>
        <div style={{ fontSize: 32, color: "#d1fae5" }}>
          {req
            ? `${operatorLabel(req.network)} · ${req.product.toUpperCase()} · ${req.recipient}`
            : "Airtime, Data, Electricity & TV"}
        </div>
        {req?.note ? (
          <div style={{ fontSize: 26, color: "#9ca3af" }}>
            &ldquo;{req.note}&rdquo;
          </div>
        ) : null}
      </div>

      <div style={{ fontSize: 22, color: "#6ee7b7" }}>
        Fiber hold invoice settles only after delivery confirms · Preimage proof
        on receipt
      </div>
    </div>,
    size
  )
}
