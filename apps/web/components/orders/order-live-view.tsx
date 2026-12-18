"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  ExternalLinkIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  WalletIcon,
  XIcon,
} from "lucide-react"

import { useDeveloperMode } from "@/components/developer-mode-provider"
import { useLocale } from "@/components/locale-provider"
import { PreimageVerifier } from "@/components/orders/preimage-verifier"
import { InvoiceQrCode } from "@/components/orders/qr-code"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import type { Dictionary } from "@/lib/i18n/en"
import {
  formatMoney,
  formatMoneyPrecise,
  intlLocale,
  isCurrency,
  localePath,
} from "@/lib/markets"
import type { SerializedOrder } from "@/lib/serialize"
import {
  brandLabelForOrder,
  resolveMarketRouteForOrder,
} from "@/lib/store-catalog"
import { cn } from "@/lib/utils"

type OrderLiveViewProps = {
  initialOrder: SerializedOrder
  capabilityToken: string | null
  demoBuyerEnabled: boolean
  brand?: string
  serverNowMs: number
}

const FIBER_TESTNET_PEERS = [
  {
    id: "studio-lsp",
    label: "Studio LSP (Recommended)",
    multiaddr:
      "/ip4/89.167.51.39/tcp/8228/p2p/QmbR399QwPLJTfW8QE3LukD1f5aHZENqw6CkaT2AYhZZZS",
  },
  {
    id: "public-node-1",
    label: "Public node1",
    multiaddr:
      "/dns4/bottle.fiber.channel/tcp/8119/p2p/QmXen3eUHhywmutEzydCsW4hXBoeVmdET2FJvMX69XJ1Eo",
  },
  {
    id: "public-node-2",
    label: "Public node2",
    multiaddr:
      "/dns4/bracer.fiber.channel/tcp/8119/p2p/QmbKyzq9qUmymW2Gi8Zq7kKVpPiNA1XUJ6uMvsUC4F3p89",
  },
] as const

const TERMINAL_STATUSES = new Set<SerializedOrder["status"]>([
  "delivered",
  "refunded",
  "expired",
])

export function OrderLiveView({
  initialOrder,
  capabilityToken,
  demoBuyerEnabled,
  brand,
  serverNowMs,
}: OrderLiveViewProps) {
  const { country, dict, href, lang } = useLocale()
  const { enabled: devMode } = useDeveloperMode()
  const [order, setOrder] = useState<SerializedOrder>(initialOrder)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [demoBusy, setDemoBusy] = useState(false)
  const [demoError, setDemoError] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(() => serverNowMs)
  const [connected, setConnected] = useState(false)
  const prevStatusRef = useRef<SerializedOrder["status"]>(initialOrder.status)

  const tokenQuery = capabilityToken
    ? `?token=${encodeURIComponent(capabilityToken)}`
    : ""

  const isTerminal =
    TERMINAL_STATUSES.has(order.status) ||
    (order.status === "reconciling" && order.providerStatus === "failed")

  useEffect(() => {
    if (isTerminal) return
    const timer = setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => clearInterval(timer)
  }, [isTerminal])

  useEffect(() => {
    if (isTerminal) return
    const source = new EventSource(
      `/api/orders/${order.id}/stream${tokenQuery}`
    )
    source.onopen = () => {
      setConnected(true)
    }
    source.addEventListener("order", (event) => {
      try {
        const parsed = JSON.parse(
          (event as MessageEvent).data
        ) as SerializedOrder
        if (
          prevStatusRef.current !== "delivered" &&
          parsed.status === "delivered"
        ) {
          toast.add({
            type: "success",
            title: "Top-up delivered!",
            description: `${brandLabelForOrder(parsed.product, parsed.network, parsed.currency)} (${parsed.recipient}) confirmed.`,
          })
        }
        prevStatusRef.current = parsed.status
        setOrder(parsed)
        setConnected(true)
      } catch {
        // Ignore malformed event chunk.
      }
    })
    source.onerror = () => {
      setConnected(false)
    }
    return () => {
      source.close()
    }
  }, [order.id, tokenQuery, isTerminal])

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      toast.add({
        type: "info",
        title: "Copied to clipboard",
      })
      setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current))
      }, 1800)
    } catch {
      // Clipboard API unavailable.
    }
  }

  async function triggerDemoPay() {
    setDemoBusy(true)
    setDemoError(null)
    try {
      const res = await fetch(`/api/orders/${order.id}/demo-pay${tokenQuery}`, {
        method: "POST",
      })
      const data = (await res.json()) as {
        order?: SerializedOrder
        error?: string
      }
      if (!res.ok) {
        setDemoError(data.error ?? "Could not trigger demo buyer wallet")
      } else if (data.order) {
        if (
          prevStatusRef.current !== "delivered" &&
          data.order.status === "delivered"
        ) {
          toast.add({
            type: "success",
            title: "Top-up delivered!",
            description: `${brandLabelForOrder(data.order.product, data.order.network, data.order.currency)} (${data.order.recipient}) confirmed.`,
          })
        }
        prevStatusRef.current = data.order.status
        setOrder(data.order)
      }
    } catch {
      setDemoError("Failed to contact server for demo payment")
    } finally {
      setDemoBusy(false)
    }
  }

  const quoteRemainingSec = Math.max(
    0,
    Math.floor((new Date(order.quoteExpiresAt).getTime() - nowMs) / 1000)
  )
  const deliverRemainingSec = order.deliverAt
    ? Math.max(
        0,
        Math.floor((new Date(order.deliverAt).getTime() - nowMs) / 1000)
      )
    : 0

  const reorderHref = useMemo(() => {
    const route = resolveMarketRouteForOrder(
      {
        product: order.product,
        network: order.network,
        currency: order.currency,
      },
      country
    )
    if (route) {
      const params = new URLSearchParams({
        recipient: order.recipient,
        amount: String(order.amount),
      })
      if (order.variationCode) params.set("variation", order.variationCode)
      if (order.product === "data") params.set("mode", "data")
      return localePath(
        route.country,
        lang,
        `/shop/${route.slug}?${params.toString()}`
      )
    }
    const params = new URLSearchParams({
      product: order.product,
      network: order.network,
      recipient: order.recipient,
      amount: String(order.amount),
      currency: order.currency,
    })
    if (order.variationCode) params.set("variation", order.variationCode)
    return href(`/?${params.toString()}`)
  }, [country, href, lang, order])

  const statusMeta = describeOrderStatus(order, dict, devMode)
  const showInvoiceCard =
    order.status === "creating_invoice" ||
    (order.status === "awaiting_payment" && order.fiberStatus !== "Received")

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link
            href={href("/")}
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "rounded-full"
            )}
          >
            <ArrowLeftIcon data-icon="inline-start" />
            {dict.backToStore}
          </Link>
          <button
            type="button"
            onClick={() => copyText("orderId", order.id)}
            className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/40 px-2.5 py-1 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
            title="Copy full order ID"
          >
            #{order.id.slice(0, 8)}
            {copiedKey === "orderId" ? (
              <CheckIcon className="size-3 text-primary" />
            ) : (
              <CopyIcon className="size-3" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Badge
            variant={
              isTerminal ? "outline" : connected ? "secondary" : "outline"
            }
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                isTerminal
                  ? "bg-muted-foreground"
                  : connected
                    ? "animate-pulse bg-primary"
                    : "bg-muted-foreground"
              )}
            />
            {isTerminal ? "Finalized" : connected ? "Live" : "Connecting"}
          </Badge>
          <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
        </div>
      </div>

      {/* Prominent Summary Hero */}
      <Card
        className={cn(
          order.status === "delivered" && "ring-primary/25",
          (order.status === "refunded" || order.status === "refunding") &&
            "ring-destructive/25"
        )}
      >
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="font-heading text-xl font-semibold tracking-tight">
                {statusMeta.headline}
              </h1>
              <CardDescription>{statusMeta.detail}</CardDescription>
            </div>
            <div className="text-left tabular-nums sm:text-right">
              <div className="font-mono text-2xl font-bold tracking-tight">
                {order.amountCkb} CKB
              </div>
              <div className="text-xs text-muted-foreground">
                {isCurrency(order.currency)
                  ? `${formatMoneyPrecise(order.amount, order.currency, lang)} + ${formatMoneyPrecise(order.fee, order.currency, lang)} fee · `
                  : `${order.amount} + ${order.fee} ${order.currency} fee · `}
                {brand && brand.trim() !== ""
                  ? brand
                  : brandLabelForOrder(
                      order.product,
                      order.network,
                      order.currency
                    )}{" "}
                ({order.recipient})
              </div>
            </div>
          </div>
        </CardHeader>

        {order.providerToken && (
          <CardContent>
            <Alert className="border-primary/25 bg-accent/50">
              <ShieldCheckIcon className="text-primary" />
              <AlertTitle>
                {order.product === "electricity"
                  ? "Prepaid Electricity Meter Token"
                  : order.product === "gift-card"
                    ? "Digital Gift Card Voucher"
                    : order.product === "esim"
                      ? "eSIM Activation Code"
                      : "Subscription Confirmation Code"}
              </AlertTitle>
              <AlertDescription className="mt-2 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <code className="rounded-xl border bg-background px-3.5 py-2 font-mono text-sm font-semibold tracking-wider break-all text-foreground sm:text-base">
                    {order.providerToken}
                  </code>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => copyText("token", order.providerToken!)}
                    className="fibup-press rounded-full"
                  >
                    {copiedKey === "token" ? (
                      <CheckIcon data-icon="inline-start" />
                    ) : (
                      <CopyIcon data-icon="inline-start" />
                    )}
                    {copiedKey === "token"
                      ? "Copied"
                      : order.product === "electricity"
                        ? "Copy Token"
                        : "Copy Code"}
                  </Button>
                </div>
                {order.product === "esim" && (
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <InvoiceQrCode
                      value={order.providerToken}
                      label="eSIM installation QR code"
                    />
                    <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
                      Scan this QR code in your phone&apos;s cellular settings
                      or paste the activation code above to install your eSIM.
                    </p>
                  </div>
                )}
              </AlertDescription>
            </Alert>
          </CardContent>
        )}

        {order.deliverAt && !isTerminal && (
          <CardContent>
            <Alert>
              <ClockIcon />
              <AlertTitle>Scheduled Delivery Hold Active</AlertTitle>
              <AlertDescription>
                {order.fiberStatus === "Received" ? (
                  deliverRemainingSec > 0 ? (
                    <>
                      Payment is held safely in flight. Delivery executes in{" "}
                      {formatSeconds(deliverRemainingSec)} (scheduled for{" "}
                      <time dateTime={order.deliverAt} suppressHydrationWarning>
                        {new Date(order.deliverAt).toLocaleTimeString(
                          intlLocale(lang)
                        )}
                      </time>
                      ).
                    </>
                  ) : (
                    "Scheduled time reached — executing delivery now."
                  )
                ) : (
                  <>
                    Pay before quote expiry to lock held funds until scheduled
                    delivery at{" "}
                    <time dateTime={order.deliverAt} suppressHydrationWarning>
                      {new Date(order.deliverAt).toLocaleTimeString(
                        intlLocale(lang)
                      )}
                    </time>
                    .
                  </>
                )}
              </AlertDescription>
            </Alert>
          </CardContent>
        )}
      </Card>

      {/* Invoice Payment Card prioritized right below summary while awaiting payment */}
      {showInvoiceCard && (
        <Card className="fibup-enter ring-primary/20">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-heading text-base font-medium">
                Pay Fiber Hold Invoice
              </h2>
              <Badge variant="secondary" className="tabular-nums">
                <ClockIcon data-icon="inline-start" />
                Quote expires in {formatSeconds(quoteRemainingSec)}
              </Badge>
            </div>
            <CardDescription>
              Scan or copy the invoice into your Fiber wallet to pay. Funds stay
              protected until delivery completes.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {order.invoiceAddress === null ? (
              <div className="flex items-center gap-3 rounded-2xl border bg-muted/30 p-6 text-sm text-muted-foreground">
                <Spinner />
                Creating hold invoice on Fibup&apos;s Fiber node…
              </div>
            ) : (
              <div className="flex flex-col gap-6 md:flex-row md:items-center">
                <InvoiceQrCode value={order.invoiceAddress} />
                <div className="flex flex-1 flex-col gap-3">
                  <div className="rounded-2xl border bg-muted/50 p-3.5 font-mono text-xs break-all text-foreground/90">
                    {order.invoiceAddress}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      onClick={() => copyText("invoice", order.invoiceAddress!)}
                      className="fibup-press rounded-full px-5"
                    >
                      {copiedKey === "invoice" ? (
                        <CheckIcon data-icon="inline-start" />
                      ) : (
                        <CopyIcon data-icon="inline-start" />
                      )}
                      {copiedKey === "invoice" ? dict.copied : dict.copyInvoice}
                    </Button>

                    {demoBuyerEnabled && (
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={
                          demoBusy ||
                          order.demoPayStatus !== "none" ||
                          quoteRemainingSec === 0
                        }
                        onClick={triggerDemoPay}
                        className="fibup-press rounded-full px-5"
                      >
                        {demoBusy ? (
                          <Spinner data-icon="inline-start" />
                        ) : (
                          <WalletIcon data-icon="inline-start" />
                        )}
                        {order.demoPayStatus === "none"
                          ? dict.payDemoWallet
                          : order.demoPayStatus === "requested"
                            ? "Demo Payment Queued…"
                            : order.demoPayStatus === "sent"
                              ? "Demo Payment Sent"
                              : "Demo Payment Failed"}
                      </Button>
                    )}
                  </div>

                  {order.demoDryRunFeeShannons !== null && (
                    <p className="text-xs text-muted-foreground tabular-nums">
                      Multi-hop dry-run route preview: fee{" "}
                      <span className="font-mono">
                        {order.demoDryRunFeeShannons} shannons
                      </span>
                      {order.demoDryRunHops !== null
                        ? ` across ${order.demoDryRunHops} hops`
                        : ""}
                      .
                    </p>
                  )}

                  {(demoError || order.demoPayError) && (
                    <Alert variant="destructive">
                      <AlertTriangleIcon />
                      <AlertDescription>
                        {demoError ?? order.demoPayError}
                      </AlertDescription>
                    </Alert>
                  )}
                </div>
              </div>
            )}

            {order.invoiceAddress !== null && (
              <Accordion className="mt-5 bg-muted/20">
                <AccordionItem value="how-to-pay">
                  <AccordionTrigger className="py-3 text-xs sm:text-sm">
                    First time paying on Fiber testnet? How to connect &amp; pay
                  </AccordionTrigger>
                  <AccordionContent className="text-xs leading-relaxed text-muted-foreground">
                    <ol className="list-decimal space-y-2.5 pl-4">
                      <li>
                        <span className="font-medium text-foreground">
                          Get a Fiber testnet wallet:
                        </span>{" "}
                        Use{" "}
                        <a
                          href="https://getfiberstudio.com"
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 font-medium text-foreground"
                        >
                          Fiber Studio
                          <ExternalLinkIcon className="size-3" />
                        </a>{" "}
                        (recommended Fiber wallet) or run your own{" "}
                        <code className="font-mono text-foreground">fnn</code>{" "}
                        testnet node, then claim testnet CKB from the{" "}
                        <a
                          href="https://faucet.nervos.org"
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 font-medium text-foreground"
                        >
                          Nervos Pudge Faucet
                          <ExternalLinkIcon className="size-3" />
                        </a>
                        .
                      </li>
                      <li>
                        <span className="font-medium text-foreground">
                          Open a channel:
                        </span>{" "}
                        <span className="font-medium text-foreground">
                          Fiber Studio
                        </span>{" "}
                        connects to{" "}
                        <span className="font-medium text-foreground">
                          Studio LSP
                        </span>{" "}
                        automatically on startup—open a CKB channel (at least{" "}
                        <code className="font-mono text-foreground">
                          100 CKB
                        </code>{" "}
                        funding) to{" "}
                        <span className="font-medium text-foreground">
                          Studio LSP
                        </span>{" "}
                        or{" "}
                        <span className="font-medium text-foreground">
                          Public node1 / node2
                        </span>
                        . On standalone{" "}
                        <code className="font-mono text-foreground">fnn</code>,
                        connect and open a channel with one of these testnet
                        peers:
                        <div className="mt-2 flex flex-col gap-2">
                          {FIBER_TESTNET_PEERS.map((node) => (
                            <div
                              key={node.id}
                              className="flex items-center justify-between gap-2 rounded-xl border bg-background/80 px-3 py-2"
                            >
                              <div className="min-w-0">
                                <div className="text-[11px] font-medium text-foreground">
                                  {node.label}
                                </div>
                                <code className="block font-mono text-[11px] break-all text-muted-foreground">
                                  {node.multiaddr}
                                </code>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  copyText(node.id, node.multiaddr)
                                }
                                className="h-7 shrink-0 rounded-full px-2.5 text-[11px]"
                              >
                                {copiedKey === node.id ? (
                                  <CheckIcon data-icon="inline-start" />
                                ) : (
                                  <CopyIcon data-icon="inline-start" />
                                )}
                                {copiedKey === node.id ? dict.copied : "Copy"}
                              </Button>
                            </div>
                          ))}
                        </div>
                      </li>
                      <li>
                        <span className="font-medium text-foreground">
                          Pay &amp; verify:
                        </span>{" "}
                        Paste or scan the hold invoice above and send payment.
                        Funds stay{" "}
                        <span className="font-medium text-foreground">
                          Inflight
                        </span>{" "}
                        until delivery completes (or a 20-digit electricity
                        token is issued), and auto-refund to your wallet if
                        delivery fails.
                      </li>
                    </ol>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            )}
          </CardContent>
        </Card>
      )}

      {devMode ? (
        <>
          {/* Dual-Track Live Timeline (Developer Mode) */}
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-heading text-base font-medium">
                    Fiber Hold Invoice
                  </h2>
                  <Badge variant="outline">
                    {order.fiberStatus ?? order.status}
                  </Badge>
                </div>
                <CardDescription>
                  HTLC funds move only after provider delivery confirmation.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col">
                <TrackStep
                  done={order.invoiceAddress !== null}
                  active={order.status === "creating_invoice"}
                  title="1. Hold invoice created"
                  detail={
                    order.paymentHash
                      ? `Payment hash ${order.paymentHash.slice(0, 14)}…`
                      : "Generating invoice on Fibup's Fiber node…"
                  }
                />
                <TrackStep
                  done={
                    order.receivedAt !== null ||
                    order.fiberStatus === "Received" ||
                    order.fiberStatus === "Paid"
                  }
                  active={
                    order.status === "awaiting_payment" &&
                    order.fiberStatus !== "Received"
                  }
                  title="2. Payment held in flight (HTLC)"
                  detail={
                    order.receivedAt !== null &&
                    (order.fiberStatus === "Cancelled" ||
                      order.fiberStatus === "Expired")
                      ? "Hold released cleanly; funds returned to buyer."
                      : order.fiberStatus === "Received"
                        ? "Wallet shows Inflight — funds are locked safely without settling."
                        : order.fiberStatus === "Paid"
                          ? "Held HTLC settled with revealed preimage."
                          : order.fiberStatus === "Cancelled" ||
                              order.fiberStatus === "Expired" ||
                              order.status === "expired"
                            ? "Invoice closed before payment; no funds taken."
                            : "Waiting for incoming Fiber HTLC."
                  }
                />
                <TrackStep
                  isLast
                  done={
                    order.status === "delivered" ||
                    order.status === "refunded" ||
                    order.status === "expired" ||
                    (order.status === "reconciling" &&
                      order.fiberStatus === "Paid")
                  }
                  active={
                    order.status === "settling" ||
                    order.status === "refunding" ||
                    order.status === "reconciling"
                  }
                  destructive={
                    order.status === "refunding" ||
                    order.status === "refunded" ||
                    (order.status === "reconciling" &&
                      order.providerStatus === "failed")
                  }
                  title={
                    order.status === "expired"
                      ? "3. Quote expired (no payment)"
                      : order.status === "refunding" ||
                          order.status === "refunded"
                        ? "3. Cancelled & refunded automatically"
                        : order.status === "reconciling"
                          ? "3. Payment captured"
                          : "3. Settled via preimage reveal"
                  }
                  detail={
                    order.status === "delivered"
                      ? "Preimage revealed on Fiber; invoice Paid."
                      : order.status === "expired"
                        ? "Quote expired before payment arrived; no funds captured."
                        : order.status === "reconciling" &&
                            order.providerStatus === "failed"
                          ? "Invoice Paid. Delivery failed afterward — Fibup will reconcile this from its float."
                          : order.status === "reconciling"
                            ? "Invoice Paid while the provider is still confirming delivery."
                            : order.status === "refunded"
                              ? "Invoice cancelled; held CKB failed back to buyer wallet."
                              : order.status === "refunding"
                                ? "Cancelling hold invoice on Fiber node…"
                                : "Waiting for provider outcome before settling."
                  }
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-heading text-base font-medium">
                    Delivery Status
                  </h2>
                  <Badge variant="outline">
                    {formatProviderStatus(order.providerStatus)}
                  </Badge>
                </div>
                <CardDescription>
                  Attempted strictly after Fiber holds your incoming HTLC.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col">
                <TrackStep
                  done={order.providerStatus !== "waiting"}
                  active={
                    order.providerStatus === "waiting" &&
                    order.fiberStatus === "Received"
                  }
                  title="1. Triggered on HTLC hold"
                  detail={`Simulated fulfillment${order.attemptCount > 0 ? ` · attempts: ${order.attemptCount}` : ""}`}
                />
                <TrackStep
                  done={
                    order.providerStatus === "delivered" ||
                    order.providerStatus === "failed" ||
                    order.status === "expired"
                  }
                  active={
                    order.providerStatus === "purchasing" ||
                    order.providerStatus === "pending"
                  }
                  title="2. Provider processing"
                  detail={
                    order.status === "expired"
                      ? "Skipped — quote expired before payment."
                      : order.providerStatus === "delivered"
                        ? "Provider accepted and fulfilled the top-up."
                        : order.providerStatus === "failed"
                          ? "Provider rejected the top-up or timed out."
                          : order.providerStatus === "pending" &&
                              order.status === "reconciling"
                            ? "Payment captured. Still requerying the same request id."
                            : order.providerStatus === "pending"
                              ? "Requerying idempotent requestId before hold deadline."
                              : order.providerStatus === "purchasing"
                                ? "Submitting the simulated top-up…"
                                : "Waiting for held HTLC."
                  }
                />
                <TrackStep
                  isLast
                  done={
                    order.providerStatus === "delivered" ||
                    order.providerStatus === "failed" ||
                    order.status === "expired"
                  }
                  active={false}
                  destructive={order.providerStatus === "failed"}
                  title={
                    order.status === "expired"
                      ? "3. Expired before fulfillment"
                      : order.providerStatus === "failed" &&
                          order.status === "reconciling"
                        ? "3. Provider failed after capture"
                        : order.providerStatus === "failed"
                          ? "3. Delivery failed — refund triggered"
                          : order.providerStatus === "delivered"
                            ? "3. Delivery confirmed"
                            : "3. Waiting for provider confirmation"
                  }
                  detail={
                    order.status === "expired"
                      ? "No provider request was placed."
                      : order.providerRef
                        ? `Provider reference: ${order.providerRef}`
                        : (order.lastError ?? "Pending provider confirmation.")
                  }
                />
              </CardContent>
            </Card>
          </div>

          {/* Preimage Cryptographic Verifier (once delivered, Developer Mode only) */}
          {(order.status === "delivered" || order.status === "reconciling") &&
            order.revealedPreimage &&
            order.paymentHash && (
              <PreimageVerifier
                expectedPaymentHash={order.paymentHash}
                revealedPreimage={order.revealedPreimage}
                hashAlgorithm={order.hashAlgorithm}
              />
            )}
        </>
      ) : (
        /* Plain-Language Consumer Order Progress */
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-base font-medium">
                Order Progress
              </h2>
              <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
            </div>
            <CardDescription>
              Your payment stays protected until your order is delivered.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col">
            <TrackStep
              done={order.invoiceAddress !== null}
              active={order.status === "creating_invoice"}
              title="1. Order created"
              detail={
                order.invoiceAddress !== null
                  ? "Your payment invoice is ready."
                  : "Preparing your payment invoice…"
              }
            />
            <TrackStep
              done={
                order.receivedAt !== null ||
                order.fiberStatus === "Received" ||
                order.fiberStatus === "Paid" ||
                order.status === "delivered" ||
                order.status === "refunded"
              }
              active={
                order.status === "awaiting_payment" &&
                order.fiberStatus !== "Received"
              }
              title="2. Payment received"
              detail={
                order.fiberStatus === "Paid" || order.status === "delivered"
                  ? "Payment confirmed."
                  : order.fiberStatus === "Received"
                    ? "Payment received and protected while we complete delivery."
                    : order.status === "refunded" || order.status === "expired"
                      ? "No payment was charged."
                      : "Waiting for your payment."
              }
            />
            <TrackStep
              isLast
              done={
                order.status === "delivered" ||
                order.status === "refunded" ||
                order.status === "expired" ||
                (order.status === "reconciling" &&
                  order.providerStatus === "failed")
              }
              active={
                order.status === "purchasing" ||
                order.status === "settling" ||
                order.status === "refunding" ||
                (order.status === "reconciling" &&
                  order.providerStatus !== "failed")
              }
              destructive={
                order.status === "refunding" ||
                order.status === "refunded" ||
                (order.status === "reconciling" &&
                  order.providerStatus === "failed")
              }
              title={
                order.status === "delivered"
                  ? "3. Delivered"
                  : order.status === "refunding" || order.status === "refunded"
                    ? "3. Automatically refunded"
                    : order.status === "expired"
                      ? "3. Order expired"
                      : order.status === "reconciling" &&
                          order.providerStatus === "failed"
                        ? "3. Follow-up required"
                        : "3. Delivering your order"
              }
              detail={
                order.status === "delivered"
                  ? "Your order has been delivered successfully."
                  : order.status === "refunded"
                    ? "Delivery could not be completed, so your payment was automatically returned."
                    : order.status === "refunding"
                      ? "Delivery could not be completed — returning your payment automatically."
                      : order.status === "expired"
                        ? "The payment window expired before payment arrived."
                        : order.status === "reconciling" &&
                            order.providerStatus === "failed"
                          ? "Payment was received, but delivery needs follow-up from our support team."
                          : order.status === "purchasing" ||
                              order.status === "settling" ||
                              order.status === "reconciling"
                            ? "Sending your order now…"
                            : "Starts automatically as soon as payment is received."
              }
            />
          </CardContent>
        </Card>
      )}

      {/* Refund / Expired Notice & Actions */}
      {(order.status === "refunded" || order.status === "expired") && (
        <Alert>
          <RotateCcwIcon />
          <AlertTitle>
            {order.status === "refunded"
              ? "Automatic Hold Invoice Refund Completed"
              : "Unpaid Quote Expired"}
          </AlertTitle>
          <AlertDescription>
            {order.status === "refunded"
              ? "The provider rejected the top-up, or the payment never became a vend. The hold invoice was cancelled and your CKB returned."
              : "The 10-minute commercial quote expired before payment arrived, and the invoice was cancelled cleanly."}
          </AlertDescription>
        </Alert>
      )}

      {order.lastError && order.status !== "refunded" && (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>Latest Processing Note</AlertTitle>
          <AlertDescription>{order.lastError}</AlertDescription>
        </Alert>
      )}

      <Separator />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Link
            href={reorderHref}
            className={cn(
              buttonVariants({ variant: "outline" }),
              "fibup-press rounded-full px-5"
            )}
          >
            <RefreshCwIcon data-icon="inline-start" />
            {dict.repeatTopUp}
          </Link>
          <Link
            href={href("/orders")}
            className={cn(
              buttonVariants({ variant: "ghost" }),
              "rounded-full px-4"
            )}
          >
            {dict.viewAllOrders}
          </Link>
        </div>
        <span className="font-mono text-xs text-muted-foreground">
          Quote rate: 1 CKB ={" "}
          {formatMoney(
            order.fiatPerCkb,
            isCurrency(order.currency) ? order.currency : "NGN",
            lang,
            {
              minimumFractionDigits: 2,
              maximumFractionDigits: order.currency === "NGN" ? 4 : 6,
            }
          )}
        </span>
      </div>
    </main>
  )
}

function TrackStep({
  done,
  active,
  destructive,
  isLast = false,
  title,
  detail,
}: {
  done: boolean
  active: boolean
  destructive?: boolean
  isLast?: boolean
  title: string
  detail: string
}) {
  return (
    <div className="flex items-stretch gap-3">
      <div className="flex flex-col items-center">
        <span
          className={cn(
            "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border",
            destructive && done
              ? "border-destructive bg-destructive/10 text-destructive"
              : done
                ? "border-primary bg-primary text-primary-foreground"
                : active
                  ? "border-primary bg-accent text-primary"
                  : "border-border bg-muted/40 text-muted-foreground"
          )}
        >
          {destructive && done ? (
            <XIcon className="size-3" />
          ) : done ? (
            <CheckIcon className="size-3" />
          ) : active ? (
            <Spinner className="size-3" />
          ) : (
            <span className="size-1.5 rounded-full bg-current" />
          )}
        </span>
        {!isLast && (
          <span
            aria-hidden="true"
            className={cn(
              "my-1 w-px flex-1",
              done ? "bg-primary/40" : "bg-border"
            )}
          />
        )}
      </div>
      <div className={cn("flex flex-col gap-0.5", !isLast && "pb-3.5")}>
        <span className="text-sm font-medium">{title}</span>
        <span className="text-xs leading-relaxed text-muted-foreground">
          {detail}
        </span>
      </div>
    </div>
  )
}

function describeOrderStatus(
  order: SerializedOrder,
  dict: Dictionary,
  devMode: boolean
): {
  label: string
  headline: string
  detail: string
  variant: "default" | "secondary" | "destructive" | "outline"
} {
  switch (order.status) {
    case "creating_invoice":
      return {
        label: dict.statusPreparing,
        headline: "Creating Fiber hold invoice…",
        detail:
          "Preimage generated safely inside worker; requesting invoice from Fiber node.",
        variant: "secondary",
      }
    case "awaiting_payment":
      if (order.fiberStatus === "Received") {
        return {
          label: dict.statusHeld,
          headline: "Payment held in flight — awaiting delivery",
          detail: order.deliverAt
            ? "Funds are locked in HTLC until your scheduled delivery window."
            : "HTLC received on Fibup's Fiber node. Calling top-up provider now.",
          variant: "secondary",
        }
      }
      return {
        label: dict.statusAwaitingPayment,
        headline: "Pay the Fiber hold invoice",
        detail:
          "Your funds stay held in flight until top-up delivery succeeds.",
        variant: "outline",
      }
    case "purchasing":
      return {
        label: dict.statusDelivering,
        headline: "Purchasing top-up from provider…",
        detail:
          "Payment is safely held. Settling only once delivery is confirmed.",
        variant: "secondary",
      }
    case "settling":
      return {
        label: dict.statusSettling,
        headline: "Delivery confirmed — revealing preimage…",
        detail: "Completing Fiber invoice settlement with cryptographic proof.",
        variant: "default",
      }
    case "delivered":
      return {
        label: dict.statusDelivered,
        headline: "Top-up delivered and settled!",
        detail: devMode
          ? "Check the cryptographic receipt proof below."
          : "Your order has been delivered successfully.",
        variant: "default",
      }
    case "reconciling":
      if (order.providerStatus === "failed") {
        return {
          label: dict.statusConfirming,
          headline: "Payment captured — provider did not complete the top-up",
          detail:
            "Fibup will make this good from its float. Your CKB payment has settled.",
          variant: "destructive",
        }
      }
      return {
        label: dict.statusConfirming,
        headline: "Payment captured — confirming the top-up",
        detail:
          "The provider accepted the order and has not finished. Fibup settled the invoice and will attach the reference when it arrives.",
        variant: "secondary",
      }
    case "refunding":
      return {
        label: dict.statusRefunding,
        headline: "Delivery failed — cancelling hold invoice…",
        detail: "Releasing your held HTLC back to your Fiber wallet.",
        variant: "destructive",
      }
    case "refunded":
      return {
        label: dict.statusRefunded,
        headline: "Hold invoice cancelled & CKB refunded",
        detail: "No funds were captured. You can retry with one click.",
        variant: "destructive",
      }
    case "expired":
      return {
        label: dict.statusExpired,
        headline: "Unpaid quote expired",
        detail: "The 10-minute quote window elapsed before payment arrived.",
        variant: "outline",
      }
    default: {
      const exhaustive: never = order.status
      throw new Error(`unsupported order status: ${String(exhaustive)}`)
    }
  }
}

function formatProviderStatus(
  status: SerializedOrder["providerStatus"]
): string {
  switch (status) {
    case "waiting":
      return "Waiting"
    case "purchasing":
      return "Purchasing"
    case "pending":
      return "Pending"
    case "delivered":
      return "Delivered"
    case "failed":
      return "Failed"
    default: {
      const exhaustive: never = status
      return String(exhaustive)
    }
  }
}

function formatSeconds(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60)
  const secs = totalSeconds % 60
  return `${mins}:${secs.toString().padStart(2, "0")}`
}
