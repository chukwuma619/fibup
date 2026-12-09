"use client"

import { useState } from "react"
import {
  CheckCircle2Icon,
  CheckIcon,
  CopyIcon,
  GiftIcon,
  KeyRoundIcon,
  QrCodeIcon,
  ZapIcon,
} from "lucide-react"

import { InvoiceQrCode } from "@/components/orders/qr-code"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { toast } from "@/components/ui/toast"
import type { ClientOrder } from "@/lib/client-orders"
import { formatNgn } from "@/lib/serialize"

export function OrderReceiptBody({ order }: { order: ClientOrder }) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  async function copyValue(key: string, value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedKey(key)
      toast.add({
        type: "info",
        title: `${label} copied`,
      })
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev))
      }, 1800)
    } catch {
      // Clipboard API unavailable
    }
  }

  const { fulfillment } = order

  return (
    <div className="fibup-enter flex flex-col gap-4">
      <Alert className="border-primary/25 bg-accent/60">
        <CheckCircle2Icon className="text-primary" />
        <AlertTitle>Delivered &amp; Settled</AlertTitle>
        <AlertDescription>{fulfillment.deliverySummary}</AlertDescription>
      </Alert>

      {/* Gift Card Voucher */}
      {fulfillment.voucherCode && (
        <div className="flex flex-col gap-3 rounded-2xl border bg-muted/40 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <GiftIcon className="size-3.5 text-primary" />
              Digital Voucher Code
            </span>
            <Badge variant="secondary">Ready to redeem</Badge>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-3.5 py-2.5">
            <code className="font-mono text-base font-semibold tracking-wider text-foreground">
              {fulfillment.voucherCode}
            </code>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                copyValue("voucher", fulfillment.voucherCode!, "Voucher code")
              }
              className="fibup-press"
            >
              {copiedKey === "voucher" ? (
                <CheckIcon data-icon="inline-start" />
              ) : (
                <CopyIcon data-icon="inline-start" />
              )}
              {copiedKey === "voucher" ? "Copied" : "Copy Code"}
            </Button>
          </div>
          {order.giftRecipientName && (
            <p className="text-xs text-muted-foreground">
              Gift for{" "}
              <strong className="text-foreground">
                {order.giftRecipientName}
              </strong>
              {order.giftMessage ? ` — "${order.giftMessage}"` : ""}
            </p>
          )}
        </div>
      )}

      {fulfillment.confirmationCode && (
        <div className="flex flex-col gap-3 rounded-2xl border bg-muted/40 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <CheckCircle2Icon className="size-3.5 text-primary" />
              {order.subCategory === "tv"
                ? "Subscription code"
                : "Bill reference"}
            </span>
            <Badge variant="secondary">Confirmed</Badge>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-3.5 py-2.5">
            <code className="font-mono text-base font-semibold tracking-wider text-foreground">
              {fulfillment.confirmationCode}
            </code>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                copyValue(
                  "confirm",
                  fulfillment.confirmationCode!,
                  "Confirmation"
                )
              }
              className="fibup-press"
            >
              {copiedKey === "confirm" ? (
                <CheckIcon data-icon="inline-start" />
              ) : (
                <CopyIcon data-icon="inline-start" />
              )}
              {copiedKey === "confirm" ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>
      )}

      {/* Prepaid Electricity Meter Token */}
      {fulfillment.meterToken && (
        <div className="flex flex-col gap-3 rounded-2xl border bg-muted/40 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <ZapIcon className="size-3.5 text-primary" />
              20-Digit Meter Token
            </span>
            {fulfillment.meterUnits && (
              <Badge variant="secondary">{fulfillment.meterUnits}</Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-3.5 py-2.5">
            <code className="font-mono text-base font-semibold tracking-wider text-foreground">
              {fulfillment.meterToken}
            </code>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                copyValue("token", fulfillment.meterToken!, "Meter token")
              }
              className="fibup-press"
            >
              {copiedKey === "token" ? (
                <CheckIcon data-icon="inline-start" />
              ) : (
                <CopyIcon data-icon="inline-start" />
              )}
              {copiedKey === "token" ? "Copied" : "Copy Token"}
            </Button>
          </div>
        </div>
      )}

      {/* eSIM Installation QR & SM-DP+ Details */}
      {fulfillment.esimActivation && (
        <div className="flex flex-col gap-4 rounded-2xl border bg-muted/40 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <QrCodeIcon className="size-3.5 text-primary" />
              eSIM Installation QR
            </span>
            <Badge variant="secondary">Scan in Settings</Badge>
          </div>

          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
            <div className="shrink-0">
              <InvoiceQrCode
                value={fulfillment.esimActivation.activationCode}
                label="eSIM installation QR code"
              />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2.5 text-xs">
              <div className="flex flex-col gap-1 rounded-xl border bg-card p-2.5">
                <span className="text-[11px] text-muted-foreground">
                  SM-DP+ Address
                </span>
                <code className="truncate font-mono font-medium text-foreground">
                  {fulfillment.esimActivation.smdpAddress}
                </code>
              </div>
              <div className="flex flex-col gap-1 rounded-xl border bg-card p-2.5">
                <span className="text-[11px] text-muted-foreground">ICCID</span>
                <code className="font-mono font-medium text-foreground">
                  {fulfillment.esimActivation.iccid}
                </code>
              </div>
              <div className="flex flex-col gap-1 rounded-xl border bg-card p-2.5">
                <span className="text-[11px] text-muted-foreground">
                  Activation Code
                </span>
                <code className="font-mono text-[11px] break-all text-foreground">
                  {fulfillment.esimActivation.activationCode}
                </code>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  copyValue(
                    "esim",
                    fulfillment.esimActivation!.activationCode,
                    "eSIM activation code"
                  )
                }
                className="fibup-press w-fit"
              >
                {copiedKey === "esim" ? (
                  <CheckIcon data-icon="inline-start" />
                ) : (
                  <CopyIcon data-icon="inline-start" />
                )}
                Copy Activation Code
              </Button>
            </div>
          </div>
        </div>
      )}

      <Separator />

      {/* Clean Receipt Rows */}
      <div className="flex flex-col gap-2 text-xs tabular-nums">
        <ReceiptRow label="Order ID" value={order.id} mono />
        <ReceiptRow
          label="Product"
          value={`${order.productName} · ${order.planLabel}`}
        />
        <ReceiptRow label="Recipient" value={order.recipient} mono />
        <ReceiptRow
          label="Total Paid"
          value={`${order.amountCkb} CKB (${formatNgn(order.totalNgn)})`}
        />
        <ReceiptRow label="Reference" value={fulfillment.providerRef} mono />
        <ReceiptRow
          label="Date"
          value={new Date(
            order.deliveredAt ?? order.createdAt
          ).toLocaleString()}
        />
        <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <KeyRoundIcon className="size-3" />
            Payment Hash
          </span>
          <span className="font-mono">
            {order.paymentHash.slice(0, 10)}…{order.paymentHash.slice(-8)}
          </span>
        </div>
      </div>
    </div>
  )
}

function ReceiptRow({
  label,
  value,
  mono = false,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={
          mono
            ? "truncate font-mono font-medium text-foreground"
            : "truncate font-medium text-foreground"
        }
      >
        {value}
      </span>
    </div>
  )
}
