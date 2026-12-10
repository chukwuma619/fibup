"use client"

import { useEffect, useRef, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import {
  CheckCircle2Icon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  ShieldCheckIcon,
  WalletIcon,
  ZapIcon,
} from "lucide-react"

import { useLocale } from "@/components/locale-provider"
import { InvoiceQrCode } from "@/components/orders/qr-code"
import { OrderReceiptBody } from "@/components/shop/order-receipt-body"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import {
  markClientOrderStatus,
  type ClientOrder,
} from "@/lib/client-orders"
import { formatNgn } from "@/lib/serialize"
import { cn } from "@/lib/utils"

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}:${secs.toString().padStart(2, "0")}`
}

export function FiberCheckoutDialog({
  order: initialOrder,
  open,
  onOpenChange,
  onOrderUpdated,
}: {
  order: ClientOrder | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onOrderUpdated: (order: ClientOrder) => void
}) {
  const { href } = useLocale()
  const [copiedInvoice, setCopiedInvoice] = useState(false)
  const [holdStep, setHoldStep] = useState<1 | 2>(1)
  const [secondsLeft, setSecondsLeft] = useState(600)
  const timersRef = useRef<number[]>([])

  function clearPendingTimers() {
    for (const timer of timersRef.current) {
      window.clearTimeout(timer)
    }
    timersRef.current = []
  }

  useEffect(() => {
    if (!open || !initialOrder || initialOrder.status !== "awaiting_payment") {
      return
    }
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => {
      window.clearInterval(interval)
    }
  }, [open, initialOrder])

  useEffect(() => {
    return () => {
      clearPendingTimers()
    }
  }, [])

  if (!initialOrder) return null

  const order = initialOrder

  async function handleCopyInvoice() {
    try {
      await navigator.clipboard.writeText(order.fiberInvoice)
      setCopiedInvoice(true)
      toast.add({
        type: "info",
        title: "Fiber invoice copied",
      })
      const timer = window.setTimeout(() => setCopiedInvoice(false), 1800)
      timersRef.current.push(timer)
    } catch {
      // Clipboard unavailable
    }
  }

  function handlePayInvoice() {
    clearPendingTimers()
    setHoldStep(1)
    const held = markClientOrderStatus(order.id, "holding")
    if (held) onOrderUpdated(held)

    const t1 = window.setTimeout(() => {
      setHoldStep(2)
    }, 650)

    const t2 = window.setTimeout(() => {
      const delivered = markClientOrderStatus(order.id, "delivered")
      if (delivered) {
        onOrderUpdated(delivered)
        toast.add({
          type: "success",
          title: `${delivered.productName} delivered!`,
          description: delivered.fulfillment.deliverySummary,
        })
      }
    }, 1650)

    timersRef.current.push(t1, t2)
  }

  function handleDialogChange(nextOpen: boolean) {
    if (!nextOpen) {
      clearPendingTimers()
    } else {
      setSecondsLeft(600)
    }
    onOpenChange(nextOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleDialogChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="h-10 w-16 shrink-0 overflow-hidden rounded-xl ring-1 ring-foreground/10">
              <Image
                src={order.productImage}
                alt={order.productName}
                width={400}
                height={250}
                unoptimized
                className="size-full object-cover"
              />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <DialogTitle className="truncate text-base">
                {order.status === "delivered"
                  ? "Order Complete"
                  : order.status === "holding"
                    ? "Confirming Delivery…"
                    : "Pay with Nervos Fiber"}
              </DialogTitle>
              <DialogDescription className="truncate text-xs">
                {order.productName} · {order.planLabel} · {order.recipient}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {order.status === "awaiting_payment" && (
          <div className="fibup-enter flex flex-col gap-5">
            <div className="flex items-center justify-between rounded-2xl bg-muted/50 px-4 py-3 tabular-nums">
              <div className="flex flex-col">
                <span className="text-xs text-muted-foreground">
                  Amount to pay
                </span>
                <span className="text-xl font-bold text-foreground">
                  {order.amountCkb} CKB
                </span>
                <span className="text-xs text-muted-foreground">
                  ≈ {formatNgn(order.totalNgn)} (incl. 2% fee)
                </span>
              </div>
              <Badge variant="secondary" className="gap-1.5">
                <ClockIcon className="size-3" />
                {formatTimer(secondsLeft)}
              </Badge>
            </div>

            <div className="flex flex-col items-center gap-4">
              <InvoiceQrCode value={order.fiberInvoice} />
              <div className="w-full rounded-2xl border bg-muted/40 p-3 font-mono text-[11px] break-all text-muted-foreground">
                {order.fiberInvoice}
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-2xl bg-accent/50 px-3.5 py-2.5 text-xs text-accent-foreground">
              <ShieldCheckIcon className="size-4 shrink-0 text-primary" />
              <span>
                Your CKB stays protected in a Fiber hold invoice until delivery
                is confirmed.
              </span>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={handleCopyInvoice}
                className="fibup-press sm:flex-1"
              >
                {copiedInvoice ? (
                  <CheckIcon data-icon="inline-start" />
                ) : (
                  <CopyIcon data-icon="inline-start" />
                )}
                {copiedInvoice ? "Copied" : "Copy Invoice"}
              </Button>
              <Button
                type="button"
                onClick={handlePayInvoice}
                className="fibup-press sm:flex-[1.4]"
              >
                <WalletIcon data-icon="inline-start" />
                Pay Fiber Invoice
              </Button>
            </div>
          </div>
        )}

        {order.status === "holding" && (
          <div className="fibup-enter flex flex-col gap-5 py-4">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-accent text-primary">
                <Spinner className="size-6" />
              </div>
              <div className="flex flex-col gap-1">
                <p className="text-sm font-semibold text-foreground">
                  Processing your {order.productName} order
                </p>
                <p className="text-xs text-muted-foreground">
                  Settling Fiber invoice once delivery completes…
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-2xl border bg-muted/30 p-4">
              <HoldStepRow
                done={true}
                active={false}
                label="Fiber hold invoice paid"
                detail={`${order.amountCkb} CKB locked safely in HTLC`}
              />
              <Separator />
              <HoldStepRow
                done={holdStep === 2}
                active={holdStep === 1}
                label={`Delivering ${order.planLabel} to ${order.recipient}`}
                detail={
                  holdStep === 2
                    ? "Delivery confirmed — revealing settlement preimage"
                    : "Sending request to provider…"
                }
              />
            </div>
          </div>
        )}

        {order.status === "delivered" && (
          <div className="flex flex-col gap-4">
            <OrderReceiptBody order={order} />
            <div className="flex flex-col gap-2 pt-1 sm:flex-row">
              <Button
                variant="outline"
                render={<Link href={href("/orders")} />}
                nativeButton={false}
                onClick={() => onOpenChange(false)}
                className="fibup-press sm:flex-1"
              >
                View Orders
              </Button>
              <Button
                type="button"
                onClick={() => onOpenChange(false)}
                className="fibup-press sm:flex-1"
              >
                <ZapIcon data-icon="inline-start" />
                Done
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function HoldStepRow({
  done,
  active,
  label,
  detail,
}: {
  done: boolean
  active: boolean
  label: string
  detail: string
}) {
  return (
    <div className="flex items-start gap-3">
      <span
        className={cn(
          "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border",
          done
            ? "border-primary bg-primary text-primary-foreground"
            : active
              ? "border-primary bg-accent text-primary"
              : "border-border text-muted-foreground"
        )}
      >
        {done ? (
          <CheckCircle2Icon className="size-3.5" />
        ) : (
          <Spinner className="size-3" />
        )}
      </span>
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-medium text-foreground">{label}</span>
        <span className="text-xs text-muted-foreground">{detail}</span>
      </div>
    </div>
  )
}
