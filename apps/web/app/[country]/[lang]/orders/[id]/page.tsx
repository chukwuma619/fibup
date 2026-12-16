import Link from "next/link"
import { readOrderAuthorized } from "@workspace/db/web"

import { OrderLiveView } from "@/components/orders/order-live-view"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { isCountry, isLanguage, localePath } from "@/lib/markets"
import { isDemoBuyerEnabled } from "@/lib/orders-api"
import { serializeOrder } from "@/lib/serialize"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

async function loadOrderPage(
  id: string,
  options: { capabilityToken: string | null; userId?: string }
) {
  const [order, serverNowMs] = await Promise.all([
    readOrderAuthorized(id, options),
    Promise.resolve(Date.now()),
  ])
  return { order, serverNowMs }
}

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ country: string; lang: string; id: string }>
  searchParams: Promise<{
    token?: string
    brand?: string
  }>
}) {
  const [{ country: cParam, lang: lParam, id }, query, session] =
    await Promise.all([params, searchParams, getServerSession()])
  const country = isCountry(cParam) ? cParam : "ng"
  const lang = isLanguage(lParam) ? lParam : "en"
  const token = typeof query.token === "string" ? query.token.trim() : null
  let order: Awaited<ReturnType<typeof readOrderAuthorized>> = null
  let serverNowMs = 0
  let loadFailed = false
  try {
    const loaded = await loadOrderPage(id, {
      capabilityToken: token,
      userId: session?.user.id,
    })
    order = loaded.order
    serverNowMs = loaded.serverNowMs
  } catch {
    loadFailed = true
  }

  if (loadFailed) {
    return (
      <main className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-16">
        <Card>
          <CardHeader>
            <CardTitle>Order temporarily unavailable</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm text-muted-foreground">
            <p>
              Could not load order details right now. Please refresh in a
              moment.
            </p>
            <div>
              <Button
                render={<Link href={localePath(country, lang, "/")} />}
                nativeButton={false}
                className="rounded-full"
              >
                Back to Top-Up Checkout
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    )
  }

  if (order === null) {
    return (
      <main className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-16">
        <Card>
          <CardHeader>
            <CardTitle>Order not found</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm text-muted-foreground">
            <p>
              This order requires either the original browser session or its
              private capability link (
              <code className="font-mono">?token=…</code>
              ).
            </p>
            <div>
              <Button
                render={<Link href={localePath(country, lang, "/")} />}
                nativeButton={false}
                className="rounded-full"
              >
                Back to Top-Up Checkout
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    )
  }

  return (
    <OrderLiveView
      initialOrder={serializeOrder(order)}
      capabilityToken={token}
      demoBuyerEnabled={isDemoBuyerEnabled()}
      brand={typeof query.brand === "string" ? query.brand : undefined}
      serverNowMs={serverNowMs}
    />
  )
}
