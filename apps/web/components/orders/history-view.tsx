"use client"

import { useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { operatorLabel } from "@workspace/providers/catalog"
import {
  ArrowRightIcon,
  ReceiptTextIcon,
  RefreshCwIcon,
  Trash2Icon,
} from "lucide-react"

import { OrderReceiptBody } from "@/components/shop/order-receipt-body"
import { useLocale } from "@/components/locale-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import {
  deleteClientRecipient,
  useClientOrders,
  useClientSavedRecipients,
  type ClientOrder,
} from "@/lib/client-orders"
import { formatMoney, isCurrency } from "@/lib/markets"
import {
  formatNgn,
  type SerializedOrder,
  type SerializedPayRequest,
  type SerializedSavedRecipient,
} from "@/lib/serialize"
import { resolveSlugFromLegacyQuery } from "@/lib/store-catalog"
import { cn } from "@/lib/utils"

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
  const { href, lang } = useLocale()
  const clientOrders = useClientOrders()
  const clientRecipients = useClientSavedRecipients()
  const [serverRecipients, setServerRecipients] = useState(initialRecipients)
  const [activeTab, setActiveTab] = useState<"orders" | "contacts">("orders")

  const [receiptOrder, setReceiptOrder] = useState<ClientOrder | null>(null)

  async function removeServerRecipient(id: string) {
    try {
      const res = await fetch(`/api/recipients/${id}`, { method: "DELETE" })
      if (res.ok) {
        setServerRecipients((prev) => prev.filter((item) => item.id !== id))
      }
    } catch {
      // Ignore network failure
    }
  }

  function removeClientRecipient(id: string, label: string) {
    deleteClientRecipient(id)
    toast.add({
      type: "info",
      title: `Removed ${label}`,
    })
  }

  const totalContacts = clientRecipients.length + serverRecipients.length
  const hasAnyOrders = clientOrders.length > 0 || initialOrders.length > 0

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 py-10 sm:px-8 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold tracking-tight">Your Orders</h1>
          <p className="text-sm text-muted-foreground">
            {isAnonymous
              ? "Stored locally on this device. Sign in anytime to sync across devices."
              : "Synced to your Fibup account."}
          </p>
        </div>

        <Button
          render={<Link href={href("/")} />}
          nativeButton={false}
          className="fibup-press rounded-full px-5"
        >
          Browse Store
          <ArrowRightIcon data-icon="inline-end" />
        </Button>
      </div>

      {/* Minimal Pill Switcher */}
      <div className="inline-flex w-fit items-center gap-1 rounded-full bg-muted/70 p-1">
        <button
          type="button"
          onClick={() => setActiveTab("orders")}
          className={cn(
            "fibup-press rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
            activeTab === "orders"
              ? "bg-foreground text-background shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          Orders
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("contacts")}
          className={cn(
            "fibup-press rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
            activeTab === "contacts"
              ? "bg-foreground text-background shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          Saved Contacts{totalContacts > 0 ? ` (${totalContacts})` : ""}
        </button>
      </div>

      {/* Orders Tab */}
      {activeTab === "orders" && (
        <div className="flex flex-col gap-10">
          {!hasAnyOrders ? (
            <div className="flex flex-col items-start gap-4 border-t pt-10">
              <p className="text-sm text-muted-foreground">
                You haven&apos;t placed any orders yet. Pick a refill, eSIM, or
                gift card from the store to get started.
              </p>
              <Button
                variant="outline"
                render={<Link href={href("/")} />}
                nativeButton={false}
                className="fibup-press rounded-full px-5"
              >
                Explore Store
              </Button>
            </div>
          ) : (
            <div className="divide-y border-y">
              {clientOrders.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-5"
                >
                  <div className="flex min-w-0 items-center gap-4">
                    <div className="h-12 w-20 shrink-0 overflow-hidden rounded-lg ring-1 ring-foreground/8">
                      <Image
                        src={order.productImage}
                        alt={order.productName}
                        width={400}
                        height={240}
                        unoptimized
                        className="size-full object-cover"
                      />
                    </div>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-foreground">
                          {order.productName}
                        </span>
                        <Badge
                          variant={
                            order.status === "delivered"
                              ? "secondary"
                              : "outline"
                          }
                          className="text-[11px]"
                        >
                          {order.status === "delivered"
                            ? "Delivered"
                            : order.status === "holding"
                              ? "Delivering"
                              : "Awaiting payment"}
                        </Badge>
                      </div>
                      <span className="truncate text-xs text-muted-foreground">
                        {order.planLabel} ·{" "}
                        <span className="font-mono">{order.recipient}</span>
                      </span>
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {order.id} ·{" "}
                        {new Date(order.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right tabular-nums">
                      <div className="text-sm font-semibold text-foreground">
                        {order.amountCkb} CKB
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {formatNgn(order.totalNgn)}
                      </div>
                    </div>

                    {order.status === "delivered" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setReceiptOrder(order)}
                        className="fibup-press rounded-full px-4"
                      >
                        <ReceiptTextIcon data-icon="inline-start" />
                        Receipt
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        render={<Link href={href(`/shop/${order.productSlug}`)} />}
                        nativeButton={false}
                        className="fibup-press rounded-full px-4"
                      >
                        Place on Fiber
                      </Button>
                    )}
                  </div>
                </div>
              ))}

              {initialOrders.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-5"
                >
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold capitalize">
                        {order.product} · {operatorLabel(order.network)}
                      </span>
                      <Badge
                        variant={
                          order.status === "delivered"
                            ? "secondary"
                            : order.status === "refunded"
                              ? "destructive"
                              : "outline"
                        }
                      >
                        {order.status}
                      </Badge>
                    </div>
                    <span className="font-mono text-xs text-muted-foreground">
                      {order.recipient}
                    </span>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right tabular-nums">
                      <div className="text-sm font-semibold">
                        {order.amountCkb} CKB
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {isCurrency(order.currency)
                          ? formatMoney(order.amount, order.currency, lang)
                          : formatNgn(order.amountNgn)}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      render={<Link href={href(`/orders/${order.id}`)} />}
                      nativeButton={false}
                      className="fibup-press rounded-full px-4"
                    >
                      Details
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {initialPayRequests.length > 0 && (
            <div className="flex flex-col gap-4">
              <h2 className="text-base font-semibold">Family Pay Links</h2>
              <div className="divide-y border-y">
                {initialPayRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm"
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium">
                        {req.requesterName} · {operatorLabel(req.network)} (
                        {isCurrency(req.currency)
                          ? formatMoney(req.amount, req.currency, lang)
                          : req.amount})
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        /pay/{req.slug} · {req.recipient}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={req.fulfilledAt ? "secondary" : "outline"}
                      >
                        {req.fulfilledAt ? "Fulfilled" : "Open"}
                      </Badge>
                      <Button
                        size="sm"
                        variant="outline"
                        render={<Link href={href(`/pay/${req.slug}`)} />}
                        nativeButton={false}
                        className="rounded-full px-4"
                      >
                        Open
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Saved Contacts Tab */}
      {activeTab === "contacts" && (
        <div>
          {totalContacts === 0 ? (
            <div className="border-t pt-10 text-sm text-muted-foreground">
              No saved contacts yet. Use &ldquo;Save&rdquo; on any product page
              to keep a phone number or meter handy.
            </div>
          ) : (
            <div className="divide-y border-y">
              {clientRecipients.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 py-4"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-sm font-medium">
                      {item.label}
                    </span>
                    <span className="truncate font-mono text-xs text-muted-foreground">
                      {item.productName} · {item.recipient}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      render={
                        <Link
                          href={href(
                            `/shop/${item.productSlug}?recipient=${encodeURIComponent(
                              item.recipient
                            )}`
                          )}
                        />
                      }
                      nativeButton={false}
                      className="fibup-press rounded-full px-4"
                    >
                      <RefreshCwIcon data-icon="inline-start" />
                      Buy
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Delete ${item.label}`}
                      onClick={() => removeClientRecipient(item.id, item.label)}
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                </div>
              ))}

              {serverRecipients.map((item) => {
                const slug =
                  resolveSlugFromLegacyQuery(item.product, item.network) ??
                  "mtn-nigeria"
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
                    className="flex items-center justify-between gap-4 py-4"
                  >
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="truncate text-sm font-medium">
                        {item.label}
                      </span>
                      <span className="truncate font-mono text-xs text-muted-foreground">
                        {operatorLabel(item.network)} · {item.recipient}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        render={
                          <Link href={href(`/shop/${slug}?${params.toString()}`)} />
                        }
                        nativeButton={false}
                        className="fibup-press rounded-full px-4"
                      >
                        <RefreshCwIcon data-icon="inline-start" />
                        Buy
                      </Button>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Delete ${item.label}`}
                        onClick={() => removeServerRecipient(item.id)}
                      >
                        <Trash2Icon />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Delivered Receipt Dialog */}
      <Dialog
        open={receiptOrder !== null}
        onOpenChange={(open) => {
          if (!open) setReceiptOrder(null)
        }}
      >
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
          {receiptOrder && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-3">
                  <div className="h-10 w-16 shrink-0 overflow-hidden rounded-lg ring-1 ring-foreground/10">
                    <Image
                      src={receiptOrder.productImage}
                      alt={receiptOrder.productName}
                      width={400}
                      height={240}
                      unoptimized
                      className="size-full object-cover"
                    />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <DialogTitle className="truncate text-base">
                      {receiptOrder.productName} Receipt
                    </DialogTitle>
                    <DialogDescription className="truncate text-xs">
                      {receiptOrder.planLabel} · {receiptOrder.recipient}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <OrderReceiptBody order={receiptOrder} />
              <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                <Button
                  variant="outline"
                  render={
                    <Link
                      href={href(
                        `/shop/${receiptOrder.productSlug}?recipient=${encodeURIComponent(
                          receiptOrder.recipient
                        )}`
                      )}
                    />
                  }
                  nativeButton={false}
                  className="fibup-press rounded-full sm:flex-1"
                >
                  <RefreshCwIcon data-icon="inline-start" />
                  Buy Again
                </Button>
                <Button
                  type="button"
                  onClick={() => setReceiptOrder(null)}
                  className="fibup-press rounded-full sm:flex-1"
                >
                  Close
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </main>
  )
}
