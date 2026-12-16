import type { Metadata } from "next"
import Link from "next/link"
import {
  freshPriceTick,
  getPayRequestBySlug,
  latestPriceTick,
} from "@workspace/db/web"
import { lockCurrencyQuote } from "@workspace/pricing"

import { PayLinkCheckout } from "@/components/pay/pay-link-checkout"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  formatMoney,
  isCountry,
  isCurrency,
  isLanguage,
  localePath,
} from "@/lib/markets"
import {
  formatShannonsToCkb,
  serializePayRequest,
  serializePayRequestOrderSummary,
} from "@/lib/serialize"
import { brandLabelForOrder } from "@/lib/store-catalog"

export const dynamic = "force-dynamic"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; lang: string }>
}): Promise<Metadata> {
  const { slug, lang } = await params
  const language = isLanguage(lang) ? lang : "en"
  let found: Awaited<ReturnType<typeof getPayRequestBySlug>>
  try {
    found = await getPayRequestBySlug(slug)
  } catch {
    found = null
  }
  if (found === null) {
    return { title: "Family Request Not Found" }
  }
  const req = found.request
  const face = formatMoney(
    req.amount,
    isCurrency(req.currency) ? req.currency : "NGN",
    language
  )
  const brand = brandLabelForOrder(req.product, req.network, req.currency)
  const title = `${req.requesterName} requests ${face} ${brand} ${req.product}`
  const description =
    req.note ||
    `Cover ${face} (${brand}) paid in CKB over Nervos Fiber hold invoices — auto-refunds if delivery fails.`

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
    },
  }
}

export default async function PaySlugPage({
  params,
}: {
  params: Promise<{ country: string; lang: string; slug: string }>
}) {
  const { country: cParam, lang: lParam, slug } = await params
  const country = isCountry(cParam) ? cParam : "ng"
  const lang = isLanguage(lParam) ? lParam : "en"
  let found: Awaited<ReturnType<typeof getPayRequestBySlug>>
  let tick: Awaited<ReturnType<typeof freshPriceTick>> = null
  try {
    const now = new Date()
    const [reqFound, fresh, latest] = await Promise.all([
      getPayRequestBySlug(slug),
      freshPriceTick(now),
      latestPriceTick(),
    ])
    found = reqFound
    tick = fresh ?? latest
  } catch {
    found = null
  }

  if (found === null) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16">
        <Card>
          <CardHeader>
            <CardTitle>Pay link not found</CardTitle>
          </CardHeader>
          <CardContent>
            <Button
              render={<Link href={localePath(country, lang, "/pay")} />}
              nativeButton={false}
              className="rounded-full"
            >
              Create a Family Request Link
            </Button>
          </CardContent>
        </Card>
      </main>
    )
  }

  let quoteCkb: string | null = null
  let fiatPerCkb: number | null = null
  if (tick !== null) {
    try {
      const reqCurrency = isCurrency(found.request.currency)
        ? found.request.currency
        : "NGN"
      const locked = lockCurrencyQuote({
        amount: found.request.amount,
        currency: reqCurrency,
        tick: {
          coingeckoUsd: tick.coingeckoUsd,
          coingeckoNgn: tick.coingeckoNgn,
          coingeckoGhs: tick.coingeckoGhs,
          coingeckoKes: tick.coingeckoKes,
          coingeckoGbp: tick.coingeckoGbp,
          coingeckoEur: tick.coingeckoEur,
          binanceCkbUsdt: tick.binanceCkbUsdt,
          fetchedAt: tick.fetchedAt,
        },
      })
      quoteCkb = formatShannonsToCkb(locked.amountShannons)
      fiatPerCkb = locked.fiatPerCkb
    } catch {
      quoteCkb = null
    }
  }

  const sanitizedLatest = found.latestOrder
    ? serializePayRequestOrderSummary(found.latestOrder)
    : null

  return (
    <PayLinkCheckout
      payRequest={serializePayRequest(found.request)}
      latestOrder={sanitizedLatest}
      quoteCkb={quoteCkb}
      fiatPerCkb={fiatPerCkb}
    />
  )
}
