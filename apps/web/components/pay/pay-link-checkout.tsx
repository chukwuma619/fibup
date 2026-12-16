"use client"

import { useState } from "react"
import Link from "next/link"
import { OPEN_HOLD_STATUSES } from "@workspace/db/limits"
import { CheckCircle2Icon, ClockIcon, LockIcon, ZapIcon } from "lucide-react"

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
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import {
  UNITS_PER_USD,
  formatDateTime,
  formatMoney,
  isCurrency,
} from "@/lib/markets"
import {
  type PublicPayRequestOrderSummary,
  type SerializedPayRequest,
} from "@/lib/serialize"
import { brandLabelForOrder, productDisplayName } from "@/lib/catalog-index"

export function PayLinkCheckout({
  payRequest,
  latestOrder,
  quoteCkb,
  ngnPerCkb,
  usdPerCkb,
}: {
  payRequest: SerializedPayRequest
  latestOrder: PublicPayRequestOrderSummary | null
  quoteCkb: string | null
  ngnPerCkb: number | null
  usdPerCkb: number | null
}) {
  const { dict, href, lang } = useLocale()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isInProgress =
    payRequest.fulfilledAt === null &&
    latestOrder !== null &&
    (OPEN_HOLD_STATUSES as readonly string[]).includes(latestOrder.status)
  const brand = brandLabelForOrder(
    payRequest.product,
    payRequest.network,
    payRequest.currency
  )
  const reqCurrency = isCurrency(payRequest.currency)
    ? payRequest.currency
    : "NGN"
  const displayRate =
    ngnPerCkb !== null
      ? reqCurrency === "NGN"
        ? ngnPerCkb
        : (usdPerCkb ?? ngnPerCkb / UNITS_PER_USD.NGN) *
          UNITS_PER_USD[reqCurrency]
      : null
  const formattedRate =
    displayRate !== null
      ? formatMoney(displayRate, reqCurrency, lang, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 6,
        })
      : null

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
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-12 sm:px-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="secondary" className="rounded-full">
              <LockIcon data-icon="inline-start" />
              {dict.familyRequestBadge}
            </Badge>
            <Badge
              variant={
                payRequest.fulfilledAt
                  ? "default"
                  : isInProgress
                    ? "secondary"
                    : "outline"
              }
            >
              {payRequest.fulfilledAt
                ? "Delivered"
                : isInProgress
                  ? "In Progress"
                  : "Open Request"}
            </Badge>
          </div>
          <CardTitle className="pt-2 text-2xl font-bold tracking-tight">
            {payRequest.requesterName} asked you to cover{" "}
            {isCurrency(payRequest.currency)
              ? formatMoney(payRequest.amount, payRequest.currency, lang)
              : payRequest.amount}
          </CardTitle>
          <CardDescription>
            {brand} · {productDisplayName(payRequest.product)} ·{" "}
            <code className="font-mono">{payRequest.recipient}</code>
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {payRequest.note && (
            <div className="rounded-2xl border bg-muted/40 p-3.5 text-sm text-foreground/90 italic">
              &ldquo;{payRequest.note}&rdquo;
            </div>
          )}

          <div className="flex flex-col gap-2.5 rounded-2xl border bg-muted/30 p-4 text-sm tabular-nums">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Recipient gets</span>
              <span className="font-medium">
                {isCurrency(payRequest.currency)
                  ? formatMoney(payRequest.amount, payRequest.currency, lang)
                  : payRequest.amount}
              </span>
            </div>
            <Separator />
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                Estimated Fiber payment (incl. 2% spread)
              </span>
              <span className="font-mono font-semibold">
                {quoteCkb ? `${quoteCkb} CKB` : "Live quote syncing…"}
              </span>
            </div>
            {formattedRate !== null && (
              <span className="text-xs text-muted-foreground">
                1 CKB = {formattedRate} · Powered by Nervos Fiber · Auto-refunds
                on failed delivery
              </span>
            )}
          </div>

          {payRequest.fulfilledAt ? (
            <Alert className="border-primary/25 bg-accent/50">
              <CheckCircle2Icon className="text-primary" />
              <AlertTitle>Already Delivered!</AlertTitle>
              <AlertDescription className="flex flex-col gap-2">
                <span>
                  Fulfilled on{" "}
                  <time
                    dateTime={payRequest.fulfilledAt}
                    suppressHydrationWarning
                  >
                    {formatDateTime(payRequest.fulfilledAt, lang)}
                  </time>
                  .
                </span>
                {latestOrder?.providerRef && (
                  <span className="text-xs text-muted-foreground">
                    Receipt ref:{" "}
                    <code className="font-mono">{latestOrder.providerRef}</code>
                  </span>
                )}
              </AlertDescription>
            </Alert>
          ) : isInProgress ? (
            <>
              <Alert>
                <ClockIcon />
                <AlertTitle>Payment Already In Progress</AlertTitle>
                <AlertDescription>
                  Someone already has an open Fiber hold invoice for this
                  request. It will unlock automatically if that attempt expires
                  or fails.
                </AlertDescription>
              </Alert>
              <Button
                type="button"
                size="lg"
                disabled
                className="h-12 w-full rounded-full text-sm font-semibold"
              >
                <ZapIcon data-icon="inline-start" />
                {dict.payWithHoldInvoice}
              </Button>
            </>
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
                className="fibup-press h-12 w-full rounded-full text-sm font-semibold"
              >
                {busy ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <ZapIcon data-icon="inline-start" />
                )}
                {dict.payWithHoldInvoice}
              </Button>
            </>
          )}

          <Button
            variant="ghost"
            size="sm"
            render={<Link href={href("/pay")} />}
            nativeButton={false}
            className="rounded-full"
          >
            Create your own family request link
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}
