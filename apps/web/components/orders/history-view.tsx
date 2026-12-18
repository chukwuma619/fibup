"use client"

import { useState } from "react"
import Link from "next/link"
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckIcon,
  CopyIcon,
  ReceiptTextIcon,
  RefreshCwIcon,
  Trash2Icon,
  UsersIcon,
  ZapIcon,
} from "lucide-react"

import { useLocale } from "@/components/locale-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import {
  formatDateTime,
  formatMoneyPrecise,
  isCurrency,
  localePath,
} from "@/lib/markets"
import type { Dictionary } from "@/lib/i18n/en"
import type {
  SerializedOrder,
  SerializedPayRequest,
  SerializedSavedRecipient,
} from "@/lib/serialize"
import {
  brandLabelForOrder,
  productDisplayName,
  resolveMarketRouteForOrder,
} from "@/lib/catalog-index"
import { cn } from "@/lib/utils"

function statusBadgeVariant(
  status: SerializedOrder["status"]
): "default" | "secondary" | "destructive" | "outline" {
  switch (status) {
    case "delivered":
      return "default"
    case "refunded":
    case "refunding":
      return "destructive"
    case "awaiting_payment":
    case "expired":
      return "outline"
    default:
      return "secondary"
  }
}

function formatOrderStatus(
  status: SerializedOrder["status"],
  dict: Dictionary
): string {
  switch (status) {
    case "creating_invoice":
      return dict.statusPreparing
    case "awaiting_payment":
      return dict.statusAwaitingPayment
    case "purchasing":
      return dict.statusDelivering
    case "settling":
      return dict.statusSettling
    case "delivered":
      return dict.statusDelivered
    case "reconciling":
      return dict.statusConfirming
    case "refunding":
      return dict.statusRefunding
    case "refunded":
      return dict.statusRefunded
    case "expired":
      return dict.statusExpired
    default: {
      const exhaustive: never = status
      return exhaustive
    }
  }
}

export function HistoryView({
  initialOrders,
  initialRecipients,
  initialPayRequests,
  isAnonymous,
}: {
  initialOrders: SerializedOrder[]
  initialRecipients: SerializedSavedRecipient[]
  initialPayRequests: SerializedPayRequest[]
  isAnonymous: boolean
}) {
  const { country, dict, href, lang } = useLocale()
  const [serverRecipients, setServerRecipients] = useState(initialRecipients)
  const [activeTab, setActiveTab] = useState<"orders" | "contacts" | "links">(
    "orders"
  )
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null)

  async function removeServerRecipient(id: string, label: string) {
    try {
      const res = await fetch(`/api/recipients/${id}`, { method: "DELETE" })
      if (res.ok) {
        setServerRecipients((prev) => prev.filter((item) => item.id !== id))
        toast.add({ type: "info", title: `Removed ${label}` })
      } else {
        toast.add({ type: "error", title: "Could not remove contact" })
      }
    } catch {
      toast.add({ type: "error", title: "Network error removing contact" })
    }
  }

  async function copyShareUrl(slug: string) {
    try {
      const url = `${window.location.origin}${href(`/pay/${slug}`)}`
      await navigator.clipboard.writeText(url)
      setCopiedSlug(slug)
      toast.add({ type: "info", title: "Pay link copied" })
      setTimeout(() => {
        setCopiedSlug((prev) => (prev === slug ? null : prev))
      }, 1800)
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-10 sm:px-8 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold tracking-tight">
            {dict.ordersTitle}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isAnonymous
              ? "Tied to your guest browser session. Sign in anytime to sync across devices."
              : "Synced to your Fibup account."}
          </p>
        </div>

        <Button
          render={<Link href={href("/")} />}
          nativeButton={false}
          className="fibup-press rounded-full px-5"
        >
          {dict.browseStore}
          <ArrowRightIcon data-icon="inline-end" />
        </Button>
      </div>

      {/* Segmented Pill Switcher */}
      <div
        role="tablist"
        aria-label="Order history sections"
        className="inline-flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-full bg-muted/80 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "orders"}
          onClick={() => setActiveTab("orders")}
          className={cn(
            "fibup-press shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
            activeTab === "orders"
              ? "bg-background text-foreground shadow-xs ring-1 ring-foreground/6"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {dict.tabOrders}
          {initialOrders.length > 0 ? ` (${initialOrders.length})` : ""}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "contacts"}
          onClick={() => setActiveTab("contacts")}
          className={cn(
            "fibup-press shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
            activeTab === "contacts"
              ? "bg-background text-foreground shadow-xs ring-1 ring-foreground/6"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {dict.tabContacts}
          {serverRecipients.length > 0 ? ` (${serverRecipients.length})` : ""}
        </button>
        {initialPayRequests.length > 0 && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "links"}
            onClick={() => setActiveTab("links")}
            className={cn(
              "fibup-press shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
              activeTab === "links"
                ? "bg-background text-foreground shadow-xs ring-1 ring-foreground/6"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {dict.tabFamilyLinks} ({initialPayRequests.length})
          </button>
        )}
      </div>

      {/* Orders Tab */}
      {activeTab === "orders" && (
        <div className="flex flex-col gap-3">
          {initialOrders.length === 0 ? (
            <div className="flex flex-col items-start gap-4 rounded-2xl border border-dashed bg-card/60 p-8">
              <div className="flex size-10 items-center justify-center rounded-xl bg-accent text-primary">
                <ReceiptTextIcon className="size-5" />
              </div>
              <div className="flex flex-col gap-1">
                <p className="text-sm font-semibold text-foreground">
                  {dict.noOrdersYet}
                </p>
                <p className="text-xs text-muted-foreground">
                  Pick a refill, eSIM, gift card, or utility bill from the store
                  to open your first Fiber hold invoice.
                </p>
              </div>
              <Button
                variant="outline"
                render={<Link href={href("/")} />}
                nativeButton={false}
                className="fibup-press rounded-full px-5"
              >
                <ZapIcon data-icon="inline-start" />
                {dict.exploreStore}
              </Button>
            </div>
          ) : (
            initialOrders.map((order) => (
              <div
                key={order.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border/70 bg-card px-5 py-4 transition-colors hover:border-foreground/20"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">
                      {productDisplayName(order.product)} ·{" "}
                      {brandLabelForOrder(
                        order.product,
                        order.network,
                        order.currency
                      )}
                    </span>
                    <Badge variant={statusBadgeVariant(order.status)}>
                      {formatOrderStatus(order.status, dict)}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-mono">{order.recipient}</span>
                    <span>·</span>
                    <time
                      dateTime={order.createdAt}
                      suppressHydrationWarning
                      className="tabular-nums"
                    >
                      {formatDateTime(order.createdAt, lang)}
                    </time>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right tabular-nums">
                    <div className="font-mono text-sm font-semibold">
                      {order.amountCkb} CKB
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {isCurrency(order.currency)
                        ? formatMoneyPrecise(order.amount, order.currency, lang)
                        : `${order.amount} ${order.currency}`}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    render={<Link href={href(`/orders/${order.id}`)} />}
                    nativeButton={false}
                    className="fibup-press rounded-full px-4"
                  >
                    {dict.details}
                    <ArrowUpRightIcon data-icon="inline-end" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Saved Contacts Tab */}
      {activeTab === "contacts" && (
        <div className="flex flex-col gap-3">
          {serverRecipients.length === 0 ? (
            <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed bg-card/60 p-8">
              <p className="text-sm font-semibold text-foreground">
                No saved contacts yet
              </p>
              <p className="text-xs text-muted-foreground">
                Use &ldquo;Save&rdquo; on any product page to keep a phone
                number, meter, or smartcard handy for one-tap refills.
              </p>
            </div>
          ) : (
            serverRecipients.map((item) => {
              const route = resolveMarketRouteForOrder(
                {
                  product: item.product,
                  network: item.network,
                  currency: item.currency,
                },
                country
              )
              const targetCountry = route?.country ?? country
              const slug = route?.slug ?? "mtn-nigeria"
              const params = new URLSearchParams({
                recipient: item.recipient,
              })
              if (item.variationCode) {
                params.set("variation", item.variationCode)
              }
              if (item.defaultAmount !== null) {
                params.set("amount", String(item.defaultAmount))
                params.set("currency", item.currency)
              }
              if (item.product === "data") {
                params.set("mode", "data")
              }
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-border/70 bg-card px-5 py-4"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-sm font-semibold">
                      {item.label}
                    </span>
                    <span className="truncate font-mono text-xs text-muted-foreground">
                      {brandLabelForOrder(
                        item.product,
                        item.network,
                        item.currency
                      )}{" "}
                      · {item.recipient}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      render={
                        <Link
                          href={localePath(
                            targetCountry,
                            lang,
                            `/shop/${slug}?${params.toString()}`
                          )}
                        />
                      }
                      nativeButton={false}
                      className="fibup-press rounded-full px-4"
                    >
                      <RefreshCwIcon data-icon="inline-start" />
                      {dict.buyAgain}
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Delete ${item.label}`}
                      onClick={() => removeServerRecipient(item.id, item.label)}
                      className="rounded-full text-muted-foreground hover:text-destructive"
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                </div>
              )
            })
          )}
        </div>
      )}

      {/* Family Pay Links Tab */}
      {activeTab === "links" && (
        <div className="flex flex-col gap-3">
          {initialPayRequests.map((req) => (
            <div
              key={req.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card px-5 py-4 text-sm"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex items-center gap-2">
                  <UsersIcon className="size-3.5 text-primary" />
                  <span className="font-semibold">
                    {req.requesterName} ·{" "}
                    {brandLabelForOrder(req.product, req.network, req.currency)}{" "}
                    (
                    {isCurrency(req.currency)
                      ? formatMoneyPrecise(req.amount, req.currency, lang)
                      : req.amount}
                    )
                  </span>
                  <Badge variant={req.fulfilledAt ? "default" : "outline"}>
                    {req.fulfilledAt ? "Fulfilled" : "Open"}
                  </Badge>
                </div>
                <span className="font-mono text-xs text-muted-foreground">
                  /pay/{req.slug} · {req.recipient}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => copyShareUrl(req.slug)}
                  className="rounded-full"
                >
                  {copiedSlug === req.slug ? (
                    <CheckIcon data-icon="inline-start" />
                  ) : (
                    <CopyIcon data-icon="inline-start" />
                  )}
                  {copiedSlug === req.slug ? "Copied" : "Copy Link"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  render={<Link href={href(`/pay/${req.slug}`)} />}
                  nativeButton={false}
                  className="fibup-press rounded-full px-4"
                >
                  Open
                  <ArrowUpRightIcon data-icon="inline-end" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  )
}
