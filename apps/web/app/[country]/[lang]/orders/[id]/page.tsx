import Link from "next/link"
import { readOrderAuthorized } from "@workspace/db/web"

import { OrderLiveView } from "@/components/orders/order-live-view"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { parsePositiveAmount } from "@/lib/markets"
import { isDemoBuyerEnabled } from "@/lib/orders-api"
import { serializeOrder } from "@/lib/serialize"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{
    token?: string
    face?: string
    ccy?: string
    brand?: string
  }>
}) {
  const [{ id }, query, session] = await Promise.all([
    params,
    searchParams,
    getServerSession(),
  ])
  const token = typeof query.token === "string" ? query.token.trim() : null
  const faceAmount = parsePositiveAmount(
    typeof query.face === "string" ? query.face : undefined
  )
  const order = await readOrderAuthorized(id, {
    capabilityToken: token,
    userId: session?.user.id,
  })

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
              <Button render={<Link href="/" />} nativeButton={false}>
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
      faceAmount={faceAmount === null ? undefined : String(faceAmount)}
      faceCurrency={typeof query.ccy === "string" ? query.ccy : undefined}
      brand={typeof query.brand === "string" ? query.brand : undefined}
    />
  )
}
