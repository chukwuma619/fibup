import type { Metadata } from "next"
import Link from "next/link"
import { freshPriceTick, getPayRequestBySlug } from "@workspace/db/web"
import { lockQuote } from "@workspace/pricing"
import { operatorLabel } from "@workspace/providers/catalog"

import { PayLinkCheckout } from "@/components/pay/pay-link-checkout"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  formatMoney,
  isCountry,
  isCurrency,
  isLanguage,
  localePath,
  toNgn,
} from "@/lib/markets"
import {
  formatShannonsToCkb,
  serializeOrder,
  serializePayRequest,
} from "@/lib/serialize"

export const dynamic = "force-dynamic"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; lang: string }>
}): Promise<Metadata> {
  const { slug, lang } = await params
  const language = isLanguage(lang) ? lang : "en"
  const found = await getPayRequestBySlug(slug)
  if (found === null) {
    return { title: "Family Request Not Found" }
  }
  const req = found.request
  const face = formatMoney(
    req.amount,
    isCurrency(req.currency) ? req.currency : "NGN",
    language
  )
  const title = `${req.requesterName} requests ${face} ${operatorLabel(req.network)} ${req.product}`
  const description =
    req.note ||
    `Cover ${face} (${operatorLabel(req.network)}) paid in CKB over Nervos Fiber hold invoices — auto-refunds if delivery fails.`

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
  const [found, tick] = await Promise.all([
    getPayRequestBySlug(slug),
    freshPriceTick(new Date()),
  ])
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
  let ngnPerCkb: number | null = null
  if (tick !== null) {
    const amountNgn = toNgn(found.request.amount, found.request.currency, {
      ngnPerCkb: tick.coingeckoNgn,
      usdPerCkb: tick.coingeckoUsd,
    })
    const locked = lockQuote({
      amountNgn,
      tick: {
        coingeckoUsd: tick.coingeckoUsd,
        coingeckoNgn: tick.coingeckoNgn,
        binanceCkbUsdt: tick.binanceCkbUsdt,
        fetchedAt: tick.fetchedAt,
      },
    })
    quoteCkb = formatShannonsToCkb(locked.amountShannons)
    ngnPerCkb = locked.ngnPerCkb
  }

  return (
    <PayLinkCheckout
      payRequest={serializePayRequest(found.request)}
      latestOrder={found.latestOrder ? serializeOrder(found.latestOrder) : null}
      quoteCkb={quoteCkb}
      ngnPerCkb={ngnPerCkb}
    />
  )
}
