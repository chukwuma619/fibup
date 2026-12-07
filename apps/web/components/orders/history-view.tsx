"use client"

import { useState } from "react"
import Link from "next/link"
import { operatorLabel } from "@workspace/providers/catalog"
import {
  ArrowRightIcon,
  BookmarkIcon,
  HistoryIcon,
  RefreshCwIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react"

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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  formatNgn,
  type SerializedOrder,
  type SerializedPayRequest,
  type SerializedSavedRecipient,
} from "@/lib/serialize"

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
  const [recipients, setRecipients] = useState(initialRecipients)

  async function removeRecipient(id: string) {
    const res = await fetch(`/api/recipients/${id}`, { method: "DELETE" })
    if (res.ok) {
      setRecipients((prev) => prev.filter((item) => item.id !== id))
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            History &amp; Saved Recipients
          </h1>
          <p className="text-sm text-muted-foreground">
            {isAnonymous
              ? "Stored in your Better Auth guest session. Upgrade with Email OTP or Passkey in the header to sync across devices."
              : "Synced to your verified Fibup account."}
          </p>
        </div>
        <Button render={<Link href="/" />} nativeButton={false}>
          New Top-Up
          <ArrowRightIcon data-icon="inline-end" />
        </Button>
      </div>

      {/* Saved Recipients */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BookmarkIcon className="size-4 text-primary" />
            Saved Recipients
          </CardTitle>
          <CardDescription>
            One-tap reorder for your frequent phones, meters, and smartcards.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {recipients.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No saved recipients yet. Click &ldquo;Save Recipient&rdquo; on the
              checkout form to store one here.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {recipients.map((item) => {
                const params = new URLSearchParams({
                  product: item.product,
                  network: item.network,
                  recipient: item.recipient,
                })
                if (item.variationCode) {
                  params.set("variation", item.variationCode)
                }
                if (item.defaultAmountNgn !== null) {
                  params.set("amount", String(item.defaultAmountNgn))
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
                        render={<Link href={`/?${params.toString()}`} />}
                        nativeButton={false}
                      >
                        <RefreshCwIcon data-icon="inline-start" />
                        Buy
                      </Button>
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        aria-label={`Delete ${item.label}`}
                        onClick={() => removeRecipient(item.id)}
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

      {/* Orders */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <HistoryIcon className="size-4 text-primary" />
            Recent Orders
          </CardTitle>
        </CardHeader>
        <CardContent>
          {initialOrders.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No orders in this session yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Service</TableHead>
                  <TableHead>Recipient</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Preimage Proof</TableHead>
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
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {order.revealedPreimage
                        ? `${order.revealedPreimage.slice(0, 12)}…`
                        : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="xs"
                        variant="outline"
                        render={<Link href={`/orders/${order.id}`} />}
                        nativeButton={false}
                      >
                        Inspect
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Created Family Links */}
      {initialPayRequests.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UsersIcon className="size-4 text-primary" />
              Family Pay-for-Me Links Created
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
    </main>
  )
}
