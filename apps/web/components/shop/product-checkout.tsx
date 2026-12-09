"use client"

import { useMemo, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import {
  ArrowLeftIcon,
  BookmarkPlusIcon,
  CheckCircle2Icon,
  GiftIcon,
  ShieldCheckIcon,
  UsersIcon,
  ZapIcon,
} from "lucide-react"

import { FiberCheckoutDialog } from "@/components/shop/fiber-checkout-dialog"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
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
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  createClientOrder,
  saveClientRecipient,
  simulateRecipientLookup,
  useClientSavedRecipients,
  type ClientOrder,
} from "@/lib/client-orders"
import { formatNgn } from "@/lib/serialize"
import {
  STORE_CATEGORIES,
  calculateQuote,
  detectNigerianCarrier,
  formatNigerianPhone,
  normalizeNigerianPhoneDigits,
  validateNigerianPhone,
  type StoreProduct,
} from "@/lib/store-catalog"
import { cn } from "@/lib/utils"

export type ProductPrefill = {
  recipient?: string
  mode?: string
  amount?: string
  variation?: string
}

export function ProductCheckout({
  product,
  ngnPerCkb,
  prefill,
}: {
  product: StoreProduct
  ngnPerCkb: number
  prefill: ProductPrefill
}) {
  const savedRecipients = useClientSavedRecipients().filter(
    (item) => item.productSlug === product.slug
  )

  const initialMode =
    product.subCategory === "telco" && prefill.mode === "data"
      ? "data"
      : "airtime"

  const [telcoMode, setTelcoMode] = useState<"airtime" | "data">(initialMode)

  const initialDataPlan =
    product.dataPlans?.find((p) => p.code === prefill.variation) ??
    product.dataPlans?.[2] ??
    product.dataPlans?.[0]

  const initialPlan =
    product.plans?.find((p) => p.code === prefill.variation) ??
    product.plans?.[0]

  const initialDenom =
    product.denominations?.[1] ?? product.denominations?.[0]

  const [selectedPlanCode, setSelectedPlanCode] = useState<string>(() => {
    if (product.subCategory === "telco") return initialDataPlan?.code ?? ""
    if (product.subCategory === "gift-card") return initialDenom?.code ?? ""
    return initialPlan?.code ?? ""
  })

  const [amountInput, setAmountInput] = useState<string>(() => {
    const parsed = Number(prefill.amount)
    if (Number.isSafeInteger(parsed) && parsed > 0) return String(parsed)
    if (product.subCategory === "telco") return "2000"
    if (product.subCategory === "electricity") return "5000"
    if (initialPlan) return String(initialPlan.amountNgn)
    if (initialDenom) return String(initialDenom.amountNgn)
    return "2000"
  })

  const [recipient, setRecipient] = useState<string>(
    prefill.recipient?.trim() ?? ""
  )

  const [isGift, setIsGift] = useState(false)
  const [giftRecipientName, setGiftRecipientName] = useState("")
  const [giftMessage, setGiftMessage] = useState("")

  const [showSaveBox, setShowSaveBox] = useState(false)
  const [saveLabel, setSaveLabel] = useState("")

  const [verifying, setVerifying] = useState(false)
  const [verifyState, setVerifyState] = useState<{
    valid: boolean
    customerName?: string
    detail?: string
    message?: string
  } | null>(null)

  const [activeOrder, setActiveOrder] = useState<ClientOrder | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)

  const categoryLabel =
    STORE_CATEGORIES.find((c) => c.id === product.category)?.label ?? "Store"

  const detectedCarrier = useMemo(() => {
    if (product.subCategory !== "telco") return null
    return detectNigerianCarrier(recipient)
  }, [product.subCategory, recipient])

  const carrierMismatch =
    detectedCarrier !== null && detectedCarrier.slug !== product.slug
      ? detectedCarrier
      : null

  const activeDataPlan = useMemo(
    () =>
      product.dataPlans?.find((p) => p.code === selectedPlanCode) ??
      product.dataPlans?.[0],
    [product.dataPlans, selectedPlanCode]
  )

  const activePlan = useMemo(
    () =>
      product.plans?.find((p) => p.code === selectedPlanCode) ??
      product.plans?.[0],
    [product.plans, selectedPlanCode]
  )

  const activeDenomination = useMemo(
    () =>
      product.denominations?.find((d) => d.code === selectedPlanCode) ??
      product.denominations?.[0],
    [product.denominations, selectedPlanCode]
  )

  const effectiveAmountNgn = useMemo(() => {
    if (product.subCategory === "telco") {
      if (telcoMode === "data") return activeDataPlan?.amountNgn ?? 0
      const parsed = Number(amountInput)
      return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0
    }
    if (product.subCategory === "esim" || product.subCategory === "tv") {
      return activePlan?.amountNgn ?? 0
    }
    if (product.subCategory === "gift-card") {
      return activeDenomination?.amountNgn ?? 0
    }
    const parsed = Number(amountInput)
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0
  }, [
    product.subCategory,
    telcoMode,
    activeDataPlan,
    activePlan,
    activeDenomination,
    amountInput,
  ])

  const quote = useMemo(
    () =>
      effectiveAmountNgn > 0
        ? calculateQuote(effectiveAmountNgn, ngnPerCkb)
        : null,
    [effectiveAmountNgn, ngnPerCkb]
  )

  const recipientValid = useMemo(() => {
    const trimmed = recipient.trim()
    if (product.subCategory === "telco") {
      return validateNigerianPhone(trimmed)
    }
    if (product.subCategory === "esim" || product.subCategory === "gift-card") {
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
    }
    return /^\d{10,16}$/.test(trimmed)
  }, [product.subCategory, recipient])

  const amountValid = useMemo(() => {
    if (effectiveAmountNgn <= 0) return false
    if (product.minAmountNgn && effectiveAmountNgn < product.minAmountNgn) {
      return false
    }
    if (product.maxAmountNgn && effectiveAmountNgn > product.maxAmountNgn) {
      return false
    }
    return true
  }, [effectiveAmountNgn, product.minAmountNgn, product.maxAmountNgn])

  const canCheckout = recipientValid && amountValid && quote !== null

  function handleSaveContact() {
    if (!saveLabel.trim() || !recipientValid) return
    saveClientRecipient({
      label: saveLabel.trim(),
      productSlug: product.slug,
      productName: product.shortName,
      recipient:
        product.subCategory === "telco"
          ? normalizeNigerianPhoneDigits(recipient)
          : recipient.trim(),
    })
    toast.add({
      type: "success",
      title: "Contact saved",
      description: `${saveLabel.trim()} added for quick top-ups.`,
    })
    setSaveLabel("")
    setShowSaveBox(false)
  }

  function handleVerifyRecipient() {
    setVerifying(true)
    setVerifyState(null)
    window.setTimeout(() => {
      const result = simulateRecipientLookup(product, recipient)
      setVerifyState(result)
      setVerifying(false)
    }, 350)
  }

  function handleCheckoutSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!canCheckout || !quote) return

    let planLabel = "Instant Top-Up"
    if (product.subCategory === "telco") {
      planLabel =
        telcoMode === "data" && activeDataPlan
          ? activeDataPlan.label
          : `${formatNgn(quote.amountNgn)} Airtime`
    } else if (product.subCategory === "esim" && activePlan) {
      planLabel = activePlan.label
    } else if (product.subCategory === "gift-card" && activeDenomination) {
      planLabel = activeDenomination.label
    } else if (product.subCategory === "electricity" && activePlan) {
      planLabel = `${activePlan.label} · ${formatNgn(quote.amountNgn)}`
    } else if (product.subCategory === "tv" && activePlan) {
      planLabel = activePlan.label
    }

    const displayRecipient =
      product.subCategory === "telco"
        ? formatNigerianPhone(recipient)
        : recipient.trim()

    const created = createClientOrder({
      product,
      planLabel,
      recipient: displayRecipient,
      giftRecipientName:
        product.subCategory === "gift-card" && isGift
          ? giftRecipientName.trim() || undefined
          : undefined,
      giftMessage:
        product.subCategory === "gift-card" && isGift
          ? giftMessage.trim() || undefined
          : undefined,
      amountNgn: quote.amountNgn,
      feeNgn: quote.feeNgn,
      totalNgn: quote.totalNgn,
      amountCkb: quote.amountCkb,
      ngnPerCkb: quote.ngnPerCkb,
    })

    setActiveOrder(created)
    setDialogOpen(true)
  }

  const familyHref = useMemo(() => {
    if (!product.backendProduct || !product.backendNetwork) return null
    const params = new URLSearchParams({
      product:
        product.subCategory === "telco" && telcoMode === "data"
          ? "data"
          : product.backendProduct,
      network: product.backendNetwork,
      amount: String(effectiveAmountNgn || 2000),
    })
    if (recipient.trim()) {
      params.set(
        "recipient",
        product.subCategory === "telco"
          ? normalizeNigerianPhoneDigits(recipient)
          : recipient.trim()
      )
    }
    if (selectedPlanCode && (product.subCategory !== "telco" || telcoMode === "data")) {
      params.set("variation", selectedPlanCode)
    }
    return `/pay?${params.toString()}`
  }, [
    product,
    telcoMode,
    effectiveAmountNgn,
    recipient,
    selectedPlanCode,
  ])

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Button
          variant="ghost"
          size="xs"
          render={<Link href="/" />}
          nativeButton={false}
          className="fibup-press -ml-2"
        >
          <ArrowLeftIcon data-icon="inline-start" />
          Store
        </Button>
        <span>/</span>
        <Link
          href={`/?category=${product.category}`}
          className="transition-colors hover:text-foreground"
        >
          {categoryLabel}
        </Link>
        <span>/</span>
        <span className="font-medium text-foreground">{product.name}</span>
      </div>

      <div className="grid gap-8 lg:grid-cols-[0.95fr_1.15fr] lg:items-start">
        {/* Left Column: Product Showcase & Details */}
        <div className="flex flex-col gap-6">
          <div className="aspect-[16/10] w-full overflow-hidden rounded-3xl bg-muted shadow-sm ring-1 ring-foreground/8">
            <Image
              src={product.image}
              alt={product.name}
              width={400}
              height={250}
              unoptimized
              className="size-full object-cover"
            />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{product.country}</Badge>
              <Badge variant="outline" className="gap-1 text-primary">
                <ZapIcon className="size-3" />
                {product.deliveryMethod}
              </Badge>
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {product.name}
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {product.description}
            </p>
          </div>

          <Accordion defaultValue={["how-it-works"]}>
            <AccordionItem value="how-it-works">
              <AccordionTrigger>How it works</AccordionTrigger>
              <AccordionContent className="text-xs leading-relaxed text-muted-foreground">
                {product.subCategory === "telco" &&
                  "Enter the Nigerian phone number, choose an airtime amount or data bundle, and pay the Fiber invoice. Credit lands directly on the recipient's line within seconds."}
                {product.subCategory === "esim" &&
                  "Select a data package and enter your email. After paying the Fiber invoice, scan the eSIM QR code in your phone settings to connect immediately."}
                {product.subCategory === "gift-card" &&
                  "Pick a card denomination and enter the delivery email. Once you pay the Fiber invoice, your digital claim code appears immediately on screen."}
                {product.subCategory === "electricity" &&
                  "Choose Prepaid or Postpaid, enter your meter number, and pay with Fiber. Prepaid meters receive a 20-digit token immediately on confirmation."}
                {product.subCategory === "tv" &&
                  "Select your bouquet, enter your smartcard / IUC number, and pay with Fiber. Your decoder activates immediately after settlement."}
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="protection">
              <AccordionTrigger>Pay-on-delivery protection</AccordionTrigger>
              <AccordionContent className="text-xs leading-relaxed text-muted-foreground">
                Fibup uses Nervos Fiber hold invoices. Your CKB is only settled
                after the order is confirmed — if delivery ever fails, the
                invoice cancels automatically and funds stay in your wallet.
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>

        {/* Right Column: Interactive Purchase Form */}
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg">
              Configure {product.shortName}
            </CardTitle>
            <CardDescription>
              Pay privately with CKB over Nervos Fiber.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form
              onSubmit={handleCheckoutSubmit}
              className="flex flex-col gap-6"
            >
              <FieldGroup>
                {/* Telco: Airtime vs Data Toggle */}
                {product.subCategory === "telco" && (
                  <Field>
                    <FieldLabel>Refill Type</FieldLabel>
                    <ToggleGroup
                      value={[telcoMode]}
                      onValueChange={(vals) => {
                        const next = vals[0]
                        if (next === "airtime" || next === "data") {
                          setTelcoMode(next)
                          if (next === "data" && product.dataPlans?.[0]) {
                            const fallback =
                              product.dataPlans.find(
                                (p) => p.code === selectedPlanCode
                              ) ?? product.dataPlans[0]
                            setSelectedPlanCode(fallback.code)
                          }
                        }
                      }}
                      variant="outline"
                      className="flex w-full"
                    >
                      <ToggleGroupItem value="airtime" className="flex-1">
                        Airtime
                      </ToggleGroupItem>
                      <ToggleGroupItem value="data" className="flex-1">
                        Data Bundle
                      </ToggleGroupItem>
                    </ToggleGroup>
                  </Field>
                )}

                {/* Electricity: Prepaid vs Postpaid */}
                {product.subCategory === "electricity" && product.plans && (
                  <Field>
                    <FieldLabel>Meter Type</FieldLabel>
                    <div className="grid grid-cols-2 gap-2.5">
                      {product.plans.map((plan) => {
                        const selected =
                          (activePlan?.code ?? "") === plan.code
                        return (
                          <button
                            key={plan.code}
                            type="button"
                            onClick={() => setSelectedPlanCode(plan.code)}
                            className={cn(
                              "fibup-press flex flex-col items-start gap-0.5 rounded-2xl border p-3 text-left transition-colors",
                              selected
                                ? "border-primary bg-accent/60"
                                : "bg-card hover:bg-muted/50"
                            )}
                          >
                            <span className="text-sm font-medium text-foreground">
                              {plan.label}
                            </span>
                            {plan.sublabel && (
                              <span className="text-xs text-muted-foreground">
                                {plan.sublabel}
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </Field>
                )}

                {/* Saved Contacts for Telco / Bills */}
                {savedRecipients.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      Saved contacts
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {savedRecipients.map((item) => (
                        <Button
                          key={item.id}
                          type="button"
                          size="xs"
                          variant="secondary"
                          onClick={() => {
                            setRecipient(item.recipient)
                            setVerifyState(null)
                          }}
                          className="fibup-press"
                        >
                          {item.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Recipient Input */}
                <Field
                  data-invalid={!recipientValid && recipient.trim().length > 0}
                >
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="shop-recipient">
                      {product.subCategory === "telco"
                        ? "Phone number"
                        : product.subCategory === "esim"
                          ? "Delivery email"
                          : product.subCategory === "gift-card"
                            ? "Recipient email"
                            : product.subCategory === "electricity"
                              ? "Meter number"
                              : "Smartcard / IUC number"}
                    </FieldLabel>

                    {(product.subCategory === "telco" ||
                      product.subCategory === "electricity" ||
                      product.subCategory === "tv") && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => setShowSaveBox((v) => !v)}
                        disabled={!recipientValid}
                      >
                        <BookmarkPlusIcon data-icon="inline-start" />
                        Save
                      </Button>
                    )}
                  </div>

                  <InputGroup className="h-10 rounded-xl">
                    {product.subCategory === "telco" && (
                      <InputGroupAddon
                        align="inline-start"
                        className="pl-3 font-mono text-xs text-muted-foreground"
                      >
                        +234
                      </InputGroupAddon>
                    )}

                    <InputGroupInput
                      id="shop-recipient"
                      type={
                        product.subCategory === "esim" ||
                        product.subCategory === "gift-card"
                          ? "email"
                          : "text"
                      }
                      inputMode={
                        product.subCategory === "esim" ||
                        product.subCategory === "gift-card"
                          ? "email"
                          : "tel"
                      }
                      value={recipient}
                      onChange={(e) => {
                        setRecipient(e.target.value)
                        setVerifyState(null)
                      }}
                      placeholder={
                        product.subCategory === "telco"
                          ? "0803 123 4567"
                          : product.subCategory === "esim" ||
                              product.subCategory === "gift-card"
                            ? "friend@example.com"
                            : product.subCategory === "electricity"
                              ? "Enter 11–13 digit meter number"
                              : "Enter 10-digit smartcard / IUC"
                      }
                      aria-invalid={
                        !recipientValid && recipient.trim().length > 0
                      }
                      className={
                        product.subCategory === "esim" ||
                        product.subCategory === "gift-card"
                          ? undefined
                          : "font-mono"
                      }
                    />

                    {(product.subCategory === "electricity" ||
                      product.subCategory === "tv") && (
                      <InputGroupAddon align="inline-end" className="pr-1.5">
                        <InputGroupButton
                          type="button"
                          onClick={handleVerifyRecipient}
                          disabled={!recipientValid || verifying}
                        >
                          {verifying && <Spinner data-icon="inline-start" />}
                          Verify
                        </InputGroupButton>
                      </InputGroupAddon>
                    )}
                  </InputGroup>

                  <FieldDescription>
                    {product.subCategory === "telco"
                      ? "Enter any Nigerian mobile number (0803…, 0802…, 0805…, 0809…)."
                      : product.subCategory === "esim"
                        ? "We'll display your eSIM QR immediately and attach it to this email."
                        : product.subCategory === "gift-card"
                          ? "Your digital gift code appears right after Fiber checkout."
                          : "Optional verification confirms the account name before payment."}
                  </FieldDescription>
                </Field>

                {/* Auto-detected Carrier Mismatch Hint */}
                {carrierMismatch && (
                  <Alert className="fibup-enter">
                    <AlertTitle className="text-xs font-semibold">
                      Looks like a {carrierMismatch.shortName} number
                    </AlertTitle>
                    <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span>
                        This prefix usually belongs to {carrierMismatch.name}.
                      </span>
                      <Button
                        size="xs"
                        variant="secondary"
                        render={
                          <Link
                            href={`/shop/${carrierMismatch.slug}?recipient=${encodeURIComponent(
                              normalizeNigerianPhoneDigits(recipient)
                            )}`}
                          />
                        }
                        nativeButton={false}
                      >
                        Switch to {carrierMismatch.shortName}
                      </Button>
                    </AlertDescription>
                  </Alert>
                )}

                {showSaveBox && (
                  <div className="fibup-enter flex items-center gap-2 rounded-2xl border bg-muted/40 p-2.5">
                    <Input
                      placeholder="Name (e.g. Mom's MTN, Lagos Home)"
                      value={saveLabel}
                      onChange={(e) => setSaveLabel(e.target.value)}
                      className="h-8 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={handleSaveContact}
                      disabled={!saveLabel.trim()}
                    >
                      Save
                    </Button>
                  </div>
                )}

                {verifyState && (
                  <Alert
                    variant={verifyState.valid ? "default" : "destructive"}
                    className="fibup-enter"
                  >
                    <CheckCircle2Icon />
                    <AlertTitle>
                      {verifyState.valid
                        ? verifyState.customerName
                        : "Could not verify number"}
                    </AlertTitle>
                    <AlertDescription>
                      {verifyState.valid
                        ? verifyState.detail
                        : verifyState.message}
                    </AlertDescription>
                  </Alert>
                )}

                {/* Telco Airtime Amounts OR Electricity Amounts */}
                {((product.subCategory === "telco" && telcoMode === "airtime") ||
                  product.subCategory === "electricity") && (
                  <Field
                    data-invalid={!amountValid && amountInput.length > 0}
                  >
                    <FieldLabel htmlFor="shop-amount">Amount (NGN)</FieldLabel>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                      {(product.quickAmountsNgn ?? [500, 1000, 2000, 5000]).map(
                        (amt) => {
                          const selected = effectiveAmountNgn === amt
                          return (
                            <button
                              key={amt}
                              type="button"
                              onClick={() => setAmountInput(String(amt))}
                              className={cn(
                                "fibup-press rounded-xl border px-2 py-2 text-xs font-semibold tabular-nums transition-colors",
                                selected
                                  ? "border-primary bg-accent text-accent-foreground"
                                  : "bg-card text-foreground hover:bg-muted/60"
                              )}
                            >
                              {formatNgn(amt)}
                            </button>
                          )
                        }
                      )}
                    </div>
                    <Input
                      id="shop-amount"
                      type="number"
                      min={product.minAmountNgn ?? 100}
                      max={product.maxAmountNgn ?? 500000}
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      aria-invalid={!amountValid && amountInput.length > 0}
                      className="mt-1 h-10 rounded-xl font-mono tabular-nums"
                    />
                  </Field>
                )}

                {/* Telco Data Plans */}
                {product.subCategory === "telco" &&
                  telcoMode === "data" &&
                  product.dataPlans && (
                    <Field>
                      <FieldLabel>Choose Data Bundle</FieldLabel>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {product.dataPlans.map((plan) => {
                          const selected =
                            (activeDataPlan?.code ?? "") === plan.code
                          return (
                            <button
                              key={plan.code}
                              type="button"
                              onClick={() => setSelectedPlanCode(plan.code)}
                              className={cn(
                                "fibup-press flex items-center justify-between gap-2 rounded-2xl border p-3 text-left transition-colors",
                                selected
                                  ? "border-primary bg-accent/60"
                                  : "bg-card hover:bg-muted/50"
                              )}
                            >
                              <div className="flex flex-col gap-0.5">
                                <span className="text-sm font-medium text-foreground">
                                  {plan.label}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {plan.sublabel}
                                </span>
                              </div>
                              <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                                {formatNgn(plan.amountNgn)}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </Field>
                  )}

                {/* eSIM Packages & TV Bouquets */}
                {(product.subCategory === "esim" ||
                  product.subCategory === "tv") &&
                  product.plans && (
                    <Field>
                      <FieldLabel>
                        {product.subCategory === "esim"
                          ? "Select Data Package"
                          : "Select Bouquet"}
                      </FieldLabel>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {product.plans.map((plan) => {
                          const selected =
                            (activePlan?.code ?? "") === plan.code
                          return (
                            <button
                              key={plan.code}
                              type="button"
                              onClick={() => setSelectedPlanCode(plan.code)}
                              className={cn(
                                "fibup-press flex items-center justify-between gap-2 rounded-2xl border p-3 text-left transition-colors",
                                selected
                                  ? "border-primary bg-accent/60"
                                  : "bg-card hover:bg-muted/50"
                              )}
                            >
                              <div className="flex flex-col gap-0.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-sm font-medium text-foreground">
                                    {plan.label}
                                  </span>
                                  {plan.tag && (
                                    <Badge
                                      variant="secondary"
                                      className="px-1.5 py-0 text-[10px]"
                                    >
                                      {plan.tag}
                                    </Badge>
                                  )}
                                </div>
                                {plan.sublabel && (
                                  <span className="text-xs text-muted-foreground">
                                    {plan.sublabel}
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                                {formatNgn(plan.amountNgn)}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </Field>
                  )}

                {/* Gift Card Denominations & Optional Gift Message */}
                {product.subCategory === "gift-card" &&
                  product.denominations && (
                    <>
                      <Field>
                        <FieldLabel>Select Amount</FieldLabel>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                          {product.denominations.map((denom) => {
                            const selected =
                              (activeDenomination?.code ?? "") === denom.code
                            return (
                              <button
                                key={denom.code}
                                type="button"
                                onClick={() => setSelectedPlanCode(denom.code)}
                                className={cn(
                                  "fibup-press flex flex-col items-start gap-0.5 rounded-2xl border p-3 text-left transition-colors",
                                  selected
                                    ? "border-primary bg-accent/60"
                                    : "bg-card hover:bg-muted/50"
                                )}
                              >
                                <span className="text-sm font-semibold text-foreground tabular-nums">
                                  {denom.label}
                                </span>
                                {denom.usdFace !== undefined && (
                                  <span className="text-xs text-muted-foreground tabular-nums">
                                    {formatNgn(denom.amountNgn)}
                                  </span>
                                )}
                              </button>
                            )
                          })}
                        </div>
                      </Field>

                      <div className="flex flex-col gap-3 rounded-2xl border bg-muted/30 p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 text-xs font-medium text-foreground">
                            <GiftIcon className="size-3.5 text-primary" />
                            Send as a gift to a friend
                          </span>
                          <Button
                            type="button"
                            size="xs"
                            variant={isGift ? "secondary" : "outline"}
                            onClick={() => setIsGift((prev) => !prev)}
                            className="fibup-press"
                          >
                            {isGift ? "Gift enabled" : "Add gift note"}
                          </Button>
                        </div>

                        {isGift && (
                          <div className="fibup-enter flex flex-col gap-3 pt-1">
                            <Input
                              placeholder="Friend's name (e.g. Tunde)"
                              value={giftRecipientName}
                              onChange={(e) =>
                                setGiftRecipientName(e.target.value)
                              }
                              className="h-9 text-xs"
                            />
                            <Textarea
                              rows={2}
                              placeholder="Personal note (optional)"
                              value={giftMessage}
                              onChange={(e) => setGiftMessage(e.target.value)}
                              className="text-xs"
                            />
                          </div>
                        )}
                      </div>
                    </>
                  )}
              </FieldGroup>

              {/* Price Summary Panel */}
              <div className="flex flex-col gap-2 rounded-2xl border bg-muted/40 p-4 text-sm tabular-nums">
                {quote ? (
                  <>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Subtotal</span>
                      <span>{formatNgn(quote.amountNgn)}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Service fee (2%)</span>
                      <span>{formatNgn(quote.feeNgn)}</span>
                    </div>
                    <Separator className="my-0.5" />
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-foreground">
                        Total in CKB
                      </span>
                      <div className="text-right">
                        <div className="text-lg font-bold text-foreground">
                          {quote.amountCkb} CKB
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          ≈ {formatNgn(quote.totalNgn)} · 1 CKB ≈ ₦
                          {quote.ngnPerCkb.toFixed(2)}
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Select a package or enter a valid amount to see your live
                    CKB total.
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2.5">
                <Button
                  type="submit"
                  size="lg"
                  disabled={!canCheckout}
                  className="fibup-press h-11 w-full rounded-2xl text-sm font-semibold"
                >
                  <ZapIcon data-icon="inline-start" />
                  Pay with Fiber
                </Button>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheckIcon className="size-3.5 text-primary" />
                    Instant refund if delivery fails
                  </span>
                  {familyHref && (
                    <Link
                      href={familyHref}
                      className="inline-flex items-center gap-1 font-medium text-foreground transition-colors hover:text-primary"
                    >
                      <UsersIcon className="size-3.5" />
                      Ask someone else to pay
                    </Link>
                  )}
                </div>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <FiberCheckoutDialog
        order={activeOrder}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onOrderUpdated={(updated) => setActiveOrder(updated)}
      />
    </main>
  )
}
