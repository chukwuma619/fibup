"use client"

import { useState } from "react"
import Link from "next/link"
import { operatorLabel } from "@workspace/providers/catalog"
import { CheckCircle2Icon, LockIcon, ZapIcon } from "lucide-react"

import { useLocale } from "@/components/locale-provider"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { formatMoney, isCurrency } from "@/lib/markets"
import {
  type SerializedOrder,
  type SerializedPayRequest,
} from "@/lib/serialize"

export function PayLinkCheckout({
  payRequest,
  latestOrder,
  quoteCkb,
  ngnPerCkb,
}: {
  payRequest: SerializedPayRequest
  latestOrder: SerializedOrder | null
  quoteCkb: string | null
  ngnPerCkb: number | null
}) {
  const { href, lang } = useLocale()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleStartPayment() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/pay-requests/${payRequest.slug}/order`, {
        method: "POST",
      })
      const data = (await res.json()) as {
        orderUrl?: string
        error?: string
      }
      if (!res.ok || !data.orderUrl) {
        setError(data.error ?? "Could not start hold-invoice payment")
      } else {
        window.location.href = href(data.orderUrl)
      }
    } catch {
      setError("Failed to start payment")
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-10 sm:px-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="secondary">
              <LockIcon data-icon="inline-start" />
              Family Top-Up Request
            </Badge>
            <Badge variant={payRequest.fulfilledAt ? "default" : "outline"}>
              {payRequest.fulfilledAt ? "Delivered" : "Open Request"}
            </Badge>
          </div>
          <CardTitle className="pt-2 text-xl">
            {payRequest.requesterName} asked you to cover{" "}
            {isCurrency(payRequest.currency)
              ? formatMoney(payRequest.amount, payRequest.currency, lang)
              : payRequest.amount}
          </CardTitle>
          <CardDescription>
            {operatorLabel(payRequest.network)} · {payRequest.product} ·{" "}
            <code className="font-mono">{payRequest.recipient}</code>
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {payRequest.note && (
            <div className="rounded-2xl bg-muted/60 p-3 text-sm italic">
              &ldquo;{payRequest.note}&rdquo;
            </div>
          )}

          <div className="flex flex-col gap-1.5 rounded-2xl border p-4 text-sm tabular-nums">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Recipient gets</span>
              <span className="font-medium">
                {isCurrency(payRequest.currency)
              ? formatMoney(payRequest.amount, payRequest.currency, lang)
              : payRequest.amount}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                Estimated Fiber payment (incl. 2% spread)
              </span>
              <span className="font-semibold">
                {quoteCkb ? `${quoteCkb} CKB` : "Live quote syncing…"}
              </span>
            </div>
            {ngnPerCkb !== null && (
              <span className="text-xs text-muted-foreground">
                1 CKB = ₦{ngnPerCkb.toFixed(4)} · Powered by Nervos Fiber ·
                Auto-refunds on failed delivery
              </span>
            )}
          </div>

          {payRequest.fulfilledAt && latestOrder ? (
            <Alert>
              <CheckCircle2Icon />
              <AlertTitle>Already Delivered!</AlertTitle>
              <AlertDescription className="flex flex-col gap-2">
                <span>
                  Fulfilled at{" "}
                  {new Date(payRequest.fulfilledAt).toLocaleString()}.
                </span>
                {latestOrder.providerToken && (
                  <code className="font-mono font-semibold">
                    Token: {latestOrder.providerToken}
                  </code>
                )}
              </AlertDescription>
            </Alert>
          ) : (
            <>
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <Button
                type="button"
                size="lg"
                disabled={busy || quoteCkb === null}
                onClick={handleStartPayment}
                className="fibup-press w-full"
              >
                {busy ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <ZapIcon data-icon="inline-start" />
                )}
                Pay with Fiber Hold Invoice
              </Button>
            </>
          )}

          <Button
            variant="ghost"
            size="sm"
            render={<Link href={href("/pay")} />}
            nativeButton={false}
          >
            Create your own family request link
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}
