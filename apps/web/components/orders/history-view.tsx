"use client"

import { useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { operatorLabel } from "@workspace/providers/catalog"
import {
  ArrowRightIcon,
  BookmarkIcon,
  HistoryIcon,
  ReceiptTextIcon,
  RefreshCwIcon,
  Trash2Icon,
  UsersIcon,
  WalletIcon,
} from "lucide-react"

import { FiberCheckoutDialog } from "@/components/shop/fiber-checkout-dialog"
import { OrderReceiptBody } from "@/components/shop/order-receipt-body"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { toast } from "@/components/ui/toast"
import {
  deleteClientRecipient,
  useClientOrders,
  useClientSavedRecipients,
  type ClientOrder,
} from "@/lib/client-orders"
import {
  formatNgn,
  type SerializedOrder,
  type SerializedPayRequest,
  type SerializedSavedRecipient,
} from "@/lib/serialize"
import { resolveSlugFromLegacyQuery } from "@/lib/store-catalog"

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
  const clientOrders = useClientOrders()
  const clientRecipients = useClientSavedRecipients()
  const [serverRecipients, setServerRecipients] = useState(initialRecipients)

  const [receiptOrder, setReceiptOrder] = useState<ClientOrder | null>(null)
  const [payDialogOrder, setPayDialogOrder] = useState<ClientOrder | null>(null)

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

  const hasSavedContacts =
    clientRecipients.length > 0 || serverRecipients.length > 0
  const hasAnyOrders = clientOrders.length > 0 || initialOrders.length > 0

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight">Your Orders</h1>
          <p className="text-sm text-muted-foreground">
            {isAnonymous
              ? "Orders and saved contacts are stored on this device. Sign in anytime to sync across devices."
              : "Synced to your Fibup account."}
          </p>
        </div>
        <Button
          render={<Link href="/" />}
          nativeButton={false}
          className="fibup-press"
        >
          Browse Store
          <ArrowRightIcon data-icon="inline-end" />
        </Button>
      </div>

      {/* Saved Contacts */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BookmarkIcon className="size-4 text-primary" />
            Saved Contacts
          </CardTitle>
          <CardDescription>
            One-tap reorder for your frequent phone numbers, meters, and
            smartcards.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!hasSavedContacts ? (
            <p className="text-sm text-muted-foreground">
              No saved contacts yet. Use &ldquo;Save&rdquo; on any product page
              to keep a phone number or meter handy.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {clientRecipients.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border p-3"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-sm font-medium">
                      {item.label}
                    </span>
                    <span className="truncate font-mono text-xs text-muted-foreground">
                      {item.productName} · {item.recipient}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      size="xs"
                      variant="secondary"
                      render={
                        <Link
                          href={`/shop/${item.productSlug}?recipient=${encodeURIComponent(item.recipient)}`}
                        />
                      }
                      nativeButton={false}
                      className="fibup-press"
                    >
                      <RefreshCwIcon data-icon="inline-start" />
                      Buy
                    </Button>
                    <Button
                      type="button"
                      size="icon-xs"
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
                if (item.defaultAmountNgn !== null) {
                  params.set("amount", String(item.defaultAmountNgn))
                }
                if (item.product === "data") {
                  params.set("mode", "data")
                }
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border p-3"
                  >
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="truncate text-sm font-medium">
                        {item.label}
                      </span>
                      <span className="truncate font-mono text-xs text-muted-foreground">
                        {operatorLabel(item.network)} · {item.recipient}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        size="xs"
                        variant="secondary"
                        render={<Link href={`/shop/${slug}?${params.toString()}`} />}
                        nativeButton={false}
                        className="fibup-press"
                      >
                        <RefreshCwIcon data-icon="inline-start" />
                        Buy
                      </Button>
                      <Button
                        type="button"
                        size="icon-xs"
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
        </CardContent>
      </Card>

      {/* Orders List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <HistoryIcon className="size-4 text-primary" />
            Recent Purchases
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {!hasAnyOrders ? (
            <div className="flex flex-col items-start gap-3 py-4">
              <p className="text-sm text-muted-foreground">
                You haven&apos;t placed any orders yet. Pick an item from the
                storefront to try instant Fiber checkout.
              </p>
              <Button
                size="sm"
                variant="outline"
                render={<Link href="/" />}
                nativeButton={false}
              >
                Explore Store
              </Button>
            </div>
          ) : (
            <>
              {clientOrders.length > 0 && (
                <div className="flex flex-col gap-3">
                  {clientOrders.map((order) => (
                    <div
                      key={order.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-card p-3.5 transition-colors hover:bg-muted/30"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <div className="h-11 w-16 shrink-0 overflow-hidden rounded-xl ring-1 ring-foreground/10">
                          <Image
                            src={order.productImage}
                            alt={order.productName}
                            width={400}
                            height={250}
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
                                  ? "default"
                                  : "secondary"
                              }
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

                      <div className="flex items-center gap-3">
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
                            className="fibup-press"
                          >
                            <ReceiptTextIcon data-icon="inline-start" />
                            Receipt
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setPayDialogOrder(order)}
                            className="fibup-press"
                          >
                            <WalletIcon data-icon="inline-start" />
                            Pay Invoice
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {initialOrders.length > 0 && (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Service</TableHead>
                      <TableHead>Recipient</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {initialOrders.map((order) => (
                      <TableRow key={order.id}>
                        <TableCell className="font-medium capitalize">
                          {order.product} · {operatorLabel(order.network)}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {order.recipient}
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {formatNgn(order.amountNgn)} ({order.amountCkb} CKB)
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              order.status === "delivered"
                                ? "default"
                                : order.status === "refunded"
                                  ? "destructive"
                                  : "outline"
                            }
                          >
                            {order.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="xs"
                            variant="outline"
                            render={<Link href={`/orders/${order.id}`} />}
                            nativeButton={false}
                          >
                            Details
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Created Family Links */}
      {initialPayRequests.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UsersIcon className="size-4 text-primary" />
              Family Pay Links
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {initialPayRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3 text-sm"
              >
                <div className="flex flex-col gap-0.5">
                  <span className="font-medium">
                    {req.requesterName} · {operatorLabel(req.network)} (
                    {formatNgn(req.amountNgn)})
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    /pay/{req.slug} · {req.recipient}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={req.fulfilledAt ? "default" : "outline"}>
                    {req.fulfilledAt ? "Fulfilled" : "Open"}
                  </Badge>
                  <Button
                    size="xs"
                    variant="outline"
                    render={<Link href={`/pay/${req.slug}`} />}
                    nativeButton={false}
                  >
                    Open Link
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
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
                  <div className="h-10 w-16 shrink-0 overflow-hidden rounded-xl ring-1 ring-foreground/10">
                    <Image
                      src={receiptOrder.productImage}
                      alt={receiptOrder.productName}
                      width={400}
                      height={250}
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
                      href={`/shop/${receiptOrder.productSlug}?recipient=${encodeURIComponent(
                        receiptOrder.recipient
                      )}`}
                    />
                  }
                  nativeButton={false}
                  className="fibup-press sm:flex-1"
                >
                  <RefreshCwIcon data-icon="inline-start" />
                  Buy Again
                </Button>
                <Button
                  type="button"
                  onClick={() => setReceiptOrder(null)}
                  className="fibup-press sm:flex-1"
                >
                  Close
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Pending Payment Resume Dialog */}
      <FiberCheckoutDialog
        order={payDialogOrder}
        open={payDialogOrder !== null}
        onOpenChange={(open) => {
          if (!open) setPayDialogOrder(null)
        }}
        onOrderUpdated={(updated) => setPayDialogOrder(updated)}
      />
    </main>
  )
}
