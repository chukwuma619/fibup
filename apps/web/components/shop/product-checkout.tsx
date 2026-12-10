"use client"

import { useMemo, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { Product } from "@workspace/providers/types"
import {
  BookmarkPlusIcon,
  CheckCircle2Icon,
  CheckIcon,
  ChevronRightIcon,
  GiftIcon,
  LinkIcon,
  ShieldCheckIcon,
  UserCheckIcon,
  UsersIcon,
  ZapIcon,
} from "lucide-react"

import { BrandCard } from "@/components/shop/brand-card"
import { useLocale } from "@/components/locale-provider"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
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
import { fill } from "@/lib/i18n/labels"
import { localPhoneDigits } from "@/lib/market-catalog"
import {
  convertMoney,
  formatMoney,
  intlLocale,
  toNgn,
  UNITS_PER_USD,
  type CurrencyCode,
} from "@/lib/markets"
import {
  saveClientRecipient,
  simulateRecipientLookup,
  useClientSavedRecipients,
} from "@/lib/client-orders"
import {
  STORE_CATEGORIES,
  STORE_PRODUCTS,
  calculateQuote,
  detectCarrier,
  dialCode,
  normalizeNigerianPhoneDigits,
  phoneIsValid,
  phonePlaceholder,
  productAvailableIn,
  productCurrency,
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
  usdPerCkb,
  prefill,
}: {
  product: StoreProduct
  ngnPerCkb: number
  usdPerCkb: number
  prefill: ProductPrefill
}) {
  const router = useRouter()
  const { country, lang, currency: displayCurrency, dict, href } = useLocale()
  const nativeCurrency = productCurrency(product)
  const money = (amount: number, currency: CurrencyCode = nativeCurrency) =>
    formatMoney(amount, currency, lang)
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

  const initialDenom = product.denominations?.[1] ?? product.denominations?.[0]

  const [selectedPlanCode, setSelectedPlanCode] = useState<string>(() => {
    if (product.subCategory === "telco") return initialDataPlan?.code ?? ""
    if (product.subCategory === "gift-card") return initialDenom?.code ?? ""
    return initialPlan?.code ?? ""
  })

  const [amountInput, setAmountInput] = useState<string>(() => {
    const parsed = Number(prefill.amount)
    if (Number.isSafeInteger(parsed) && parsed > 0) return String(parsed)
    const quick =
      product.quickAmountsNgn?.[1] ??
      product.quickAmountsNgn?.[0] ??
      product.minAmountNgn
    if (product.subCategory === "telco" || product.subCategory === "electricity") {
      return String(quick ?? 10)
    }
    if (initialPlan) return String(initialPlan.amountNgn)
    if (initialDenom) return String(initialDenom.amountNgn)
    return String(quick ?? 10)
  })

  const [recipient, setRecipient] = useState<string>(
    prefill.recipient?.trim() ?? ""
  )

  const [isGift, setIsGift] = useState(false)
  const [giftRecipientName, setGiftRecipientName] = useState("")
  const [giftMessage, setGiftMessage] = useState("")

  const [showSaveBox, setShowSaveBox] = useState(false)
  const [saveLabel, setSaveLabel] = useState("")
  const [copiedLink, setCopiedLink] = useState(false)

  const [verifying, setVerifying] = useState(false)
  const [verifyState, setVerifyState] = useState<{
    valid: boolean
    customerName?: string
    detail?: string
    message?: string
  } | null>(null)

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const categoryLabel =
    STORE_CATEGORIES.find((c) => c.id === product.category)?.label ?? "Store"

  const siblingProducts = useMemo(
    () =>
      STORE_PRODUCTS.filter(
        (item) =>
          productAvailableIn(item, country) &&
          item.category === product.category &&
          item.slug !== product.slug
      ).slice(0, 4),
    [country, product.category, product.slug]
  )

  const detectedCarrier = useMemo(() => {
    if (product.subCategory !== "telco") return null
    return detectCarrier(country, recipient)
  }, [country, product.subCategory, recipient])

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
        ? calculateQuote(effectiveAmountNgn, nativeCurrency, {
            ngnPerCkb,
            usdPerCkb,
          })
        : null,
    [effectiveAmountNgn, nativeCurrency, ngnPerCkb, usdPerCkb]
  )

  function digitsForOrder(raw: string): string {
    if (country === "ng") return normalizeNigerianPhoneDigits(raw)
    return localPhoneDigits(country, raw)
  }

  const recipientValid = useMemo(() => {
    const trimmed = recipient.trim()
    if (product.subCategory === "telco") {
      return phoneIsValid(country, trimmed)
    }
    if (product.subCategory === "esim" || product.subCategory === "gift-card") {
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
    }
    return /^\d{10,16}$/.test(trimmed)
  }, [country, product.subCategory, recipient])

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

  async function handleCopyProductLink() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopiedLink(true)
      toast.add({ type: "info", title: "Product link copied" })
      window.setTimeout(() => setCopiedLink(false), 1800)
    } catch {
      // Clipboard unavailable
    }
  }

  function handleSaveContact() {
    if (!saveLabel.trim() || !recipientValid) return
    saveClientRecipient({
      label: saveLabel.trim(),
      productSlug: product.slug,
      productName: product.shortName,
      recipient:
        product.subCategory === "telco"
          ? digitsForOrder(recipient)
          : recipient.trim(),
    })
    toast.add({
      type: "success",
      title: "Contact saved",
      description: `${saveLabel.trim()} added for quick refills.`,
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

  function checkoutProduct(): Product | null {
    if (
      product.backendProduct === undefined ||
      product.backendNetwork === undefined
    ) {
      return null
    }
    if (product.subCategory === "telco") {
      return telcoMode === "data" ? "data" : "airtime"
    }
    return product.backendProduct
  }

  async function handleCheckoutSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!canCheckout || !quote) return
    const apiProduct = checkoutProduct()
    if (apiProduct === null || product.backendNetwork === undefined) {
      setSubmitError("This product cannot open a Fiber invoice.")
      return
    }
    const variationCode =
      apiProduct === "airtime" ? undefined : selectedPlanCode
    if (variationCode !== undefined && variationCode.trim() === "") {
      setSubmitError("Choose a plan before paying.")
      return
    }
    const orderRecipient =
      product.subCategory === "telco"
        ? digitsForOrder(recipient)
        : recipient.trim()

    setSubmitting(true)
    setSubmitError(null)
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          product: apiProduct,
          network: product.backendNetwork,
          recipient: orderRecipient,
          variationCode,
          amountNgn: quote.amountNgn,
        }),
      })
      const data = (await res.json()) as {
        orderUrl?: string
        error?: string
      }
      if (!res.ok || !data.orderUrl) {
        setSubmitError(data.error ?? "Could not create the Fiber invoice")
        return
      }
      const target = new URL(data.orderUrl, "http://localhost")
      target.searchParams.set("brand", product.shortName)
      target.searchParams.set("face", String(quote.total))
      target.searchParams.set("ccy", nativeCurrency)
      router.push(href(`${target.pathname}${target.search}`))
    } catch {
      setSubmitError("Network error while creating the Fiber invoice")
    } finally {
      setSubmitting(false)
    }
  }

  const familyHref = useMemo(() => {
    if (!product.backendProduct || !product.backendNetwork) return null
    const params = new URLSearchParams({
      product:
        product.subCategory === "telco" && telcoMode === "data"
          ? "data"
          : product.backendProduct,
      network: product.backendNetwork,
      amount: String(
        quote?.amountNgn ??
          toNgn(effectiveAmountNgn || product.minAmountNgn || 10, nativeCurrency, {
            ngnPerCkb,
            usdPerCkb,
          })
      ),
    })
    if (recipient.trim()) {
      params.set(
        "recipient",
        product.subCategory === "telco"
          ? digitsForOrder(recipient)
          : recipient.trim()
      )
    }
    if (
      selectedPlanCode &&
      (product.subCategory !== "telco" || telcoMode === "data")
    ) {
      params.set("variation", selectedPlanCode)
    }
    return href(`/pay?${params.toString()}`)
  }, [product, telcoMode, effectiveAmountNgn, recipient, selectedPlanCode, href, country, quote, nativeCurrency, ngnPerCkb, usdPerCkb])

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col px-4 pt-6 pb-20 sm:px-8">
      {/* Main 2-Column Split */}
      <div className="grid gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:items-start lg:gap-16">
        {/* Left: Serene Brand Showcase Stage */}
        <div className="relative flex aspect-4/3 items-center justify-center rounded-2xl bg-muted/55 p-8 sm:aspect-square sm:p-14">
          <button
            type="button"
            onClick={handleCopyProductLink}
            aria-label="Copy product link"
            className="fibup-press absolute top-4 right-4 flex size-9 items-center justify-center rounded-full bg-background/85 text-muted-foreground shadow-xs transition-colors hover:bg-background hover:text-foreground"
          >
            {copiedLink ? (
              <CheckIcon className="size-4 text-primary" />
            ) : (
              <LinkIcon className="size-4" />
            )}
          </button>

          <div className="aspect-5/3 w-full max-w-90 overflow-hidden rounded-xl shadow-md ring-1 ring-foreground/8">
            <Image
              src={product.image}
              alt={product.name}
              width={400}
              height={240}
              unoptimized
              className="size-full object-cover"
            />
          </div>
        </div>

        {/* Right: Clean Unboxed Purchase Controls */}
        <div className="flex flex-col">
          {/* Quiet Breadcrumb */}
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span>{product.country}</span>
            <ChevronRightIcon className="size-3.5" />
            <Link
              href={href(`/?category=${product.category}#catalog`)}
              className="transition-colors hover:text-foreground"
            >
              {categoryLabel}
            </Link>
          </div>

          <h1 className="mt-2 text-3xl font-bold tracking-tight">
            {product.name}
          </h1>

          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
            {product.description}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span>
              Works in:{" "}
              <strong className="font-medium text-foreground">
                {product.country}
              </strong>
            </span>
            <span>·</span>
            <span>{product.deliveryMethod}</span>
          </div>

          <form
            onSubmit={handleCheckoutSubmit}
            className="mt-7 flex flex-col gap-5"
          >
            <FieldGroup className="gap-5">
              {/* Telco: Minimal Airtime / Data Switch */}
              {product.subCategory === "telco" && (
                <Field>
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
                    className="inline-flex w-fit rounded-full p-1"
                  >
                    <ToggleGroupItem
                      value="airtime"
                      className="rounded-full px-5"
                    >
                      Airtime
                    </ToggleGroupItem>
                    <ToggleGroupItem value="data" className="rounded-full px-5">
                      Data Bundle
                    </ToggleGroupItem>
                  </ToggleGroup>
                </Field>
              )}

              {/* Electricity: Prepaid vs Postpaid */}
              {product.subCategory === "electricity" && product.plans && (
                <Field>
                  <FieldLabel>Meter type</FieldLabel>
                  <div className="grid grid-cols-2 gap-3">
                    {product.plans.map((plan) => {
                      const selected = (activePlan?.code ?? "") === plan.code
                      return (
                        <button
                          key={plan.code}
                          type="button"
                          onClick={() => setSelectedPlanCode(plan.code)}
                          className={cn(
                            "fibup-press flex flex-col items-start gap-0.5 rounded-xl border p-3.5 text-left transition-colors",
                            selected
                              ? "border-foreground bg-muted/50"
                              : "hover:bg-muted/35"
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

              {/* Telco Airtime OR Electricity Amount */}
              {((product.subCategory === "telco" && telcoMode === "airtime") ||
                product.subCategory === "electricity") && (
                <Field data-invalid={!amountValid && amountInput.length > 0}>
                  <FieldLabel htmlFor="shop-amount">
                    {fill(dict.amountLabel, { currency: nativeCurrency })}
                  </FieldLabel>
                  <Input
                    id="shop-amount"
                    type="number"
                    min={product.minAmountNgn ?? 100}
                    max={product.maxAmountNgn ?? 500000}
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    aria-invalid={!amountValid && amountInput.length > 0}
                    className="h-12 rounded-xl font-mono text-base tabular-nums"
                  />
                  <div className="flex flex-wrap gap-2 pt-1">
                    {(
                      product.quickAmountsNgn ?? [500, 1000, 2000, 5000, 10000]
                    ).map((amt) => {
                      const selected = effectiveAmountNgn === amt
                      return (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setAmountInput(String(amt))}
                          className={cn(
                            "fibup-press rounded-full border px-3.5 py-1.5 text-xs font-medium tabular-nums transition-colors",
                            selected
                              ? "border-foreground bg-foreground text-background"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {money(amt)}
                        </button>
                      )
                    })}
                  </div>
                </Field>
              )}

              {/* Telco Data Plans */}
              {product.subCategory === "telco" &&
                telcoMode === "data" &&
                product.dataPlans && (
                  <Field>
                    <FieldLabel>Select data bundle</FieldLabel>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {product.dataPlans.map((plan) => {
                        const selected =
                          (activeDataPlan?.code ?? "") === plan.code
                        return (
                          <button
                            key={plan.code}
                            type="button"
                            onClick={() => setSelectedPlanCode(plan.code)}
                            className={cn(
                              "fibup-press flex items-center justify-between gap-2 rounded-xl border p-3.5 text-left transition-colors",
                              selected
                                ? "border-foreground bg-muted/50"
                                : "hover:bg-muted/35"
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
                            <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
                              {money(plan.amountNgn)}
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
                        ? "Select data package"
                        : "Select bouquet"}
                    </FieldLabel>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {product.plans.map((plan) => {
                        const selected = (activePlan?.code ?? "") === plan.code
                        return (
                          <button
                            key={plan.code}
                            type="button"
                            onClick={() => setSelectedPlanCode(plan.code)}
                            className={cn(
                              "fibup-press flex items-center justify-between gap-2 rounded-xl border p-3.5 text-left transition-colors",
                              selected
                                ? "border-foreground bg-muted/50"
                                : "hover:bg-muted/35"
                            )}
                          >
                            <div className="flex flex-col gap-0.5">
                              <span className="text-sm font-medium text-foreground">
                                {plan.label}
                              </span>
                              {plan.sublabel && (
                                <span className="text-xs text-muted-foreground">
                                  {plan.sublabel}
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
                              {money(plan.amountNgn)}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </Field>
                )}

              {/* Gift Card Denominations */}
              {product.subCategory === "gift-card" && product.denominations && (
                <Field>
                  <FieldLabel>Select amount</FieldLabel>
                  <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                    {product.denominations.map((denom) => {
                      const selected =
                        (activeDenomination?.code ?? "") === denom.code
                      return (
                        <button
                          key={denom.code}
                          type="button"
                          onClick={() => setSelectedPlanCode(denom.code)}
                          className={cn(
                            "fibup-press flex flex-col items-start gap-0.5 rounded-xl border p-3 text-left transition-colors",
                            selected
                              ? "border-foreground bg-muted/50"
                              : "hover:bg-muted/35"
                          )}
                        >
                          <span className="text-sm font-semibold text-foreground tabular-nums">
                            {denom.label}
                          </span>
                          {denom.usdFace !== undefined && (
                            <span className="text-[11px] text-muted-foreground tabular-nums">
                              {money(denom.amountNgn)}
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </Field>
              )}

              {/* Saved Contacts (only when present) */}
              {savedRecipients.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-xs text-muted-foreground">
                    Saved:
                  </span>
                  {savedRecipients.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setRecipient(item.recipient)
                        setVerifyState(null)
                      }}
                      className="fibup-press rounded-full bg-muted px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted/80"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Recipient Field */}
              <Field
                data-invalid={!recipientValid && recipient.trim().length > 0}
              >
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="shop-recipient">
                    {product.subCategory === "telco"
                      ? "Phone number to refill"
                      : product.subCategory === "esim"
                        ? "Email for eSIM QR"
                        : product.subCategory === "gift-card"
                          ? "Delivery email"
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

                <InputGroup className="h-12 rounded-xl">
                  {product.subCategory === "telco" && (
                    <InputGroupAddon
                      align="inline-start"
                      className="pl-3.5 font-mono text-xs text-muted-foreground"
                    >
                      {dialCode(country)}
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
                        ? phonePlaceholder(country)
                        : product.subCategory === "esim" ||
                            product.subCategory === "gift-card"
                          ? "you@example.com"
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
                        ? "text-base"
                        : "font-mono text-base"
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
              </Field>

              {carrierMismatch && (
                <Alert className="fibup-enter">
                  <AlertTitle className="text-xs font-semibold">
                    Looks like a {carrierMismatch.shortName} number
                  </AlertTitle>
                  <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>Switch directly to {carrierMismatch.name}?</span>
                    <Button
                      size="xs"
                      variant="secondary"
                      render={
                        <Link
                          href={href(
                            `/shop/${carrierMismatch.slug}?recipient=${encodeURIComponent(
                              digitsForOrder(recipient)
                            )}`
                          )}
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
                <div className="fibup-enter flex items-center gap-2 rounded-xl border bg-muted/40 p-2.5">
                  <Input
                    placeholder="Name (e.g. Mom's MTN)"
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

              {/* Optional Gift Details when toggled via "Purchase as gift" */}
              {product.subCategory === "gift-card" && isGift && (
                <div className="fibup-enter flex flex-col gap-3 rounded-xl border bg-muted/35 p-3.5">
                  <Input
                    placeholder="Recipient's name (e.g. Tunde)"
                    value={giftRecipientName}
                    onChange={(e) => setGiftRecipientName(e.target.value)}
                    className="h-9 text-xs"
                  />
                  <Textarea
                    rows={2}
                    placeholder="Personal gift message (optional)"
                    value={giftMessage}
                    onChange={(e) => setGiftMessage(e.target.value)}
                    className="text-xs"
                  />
                </div>
              )}
            </FieldGroup>

            {/* Quiet 1-Line Live Total */}
            {quote && (
              <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                <span>
                  {fill(dict.ckbRate, {
                    rate: new Intl.NumberFormat(intlLocale(lang), {
                      style: "currency",
                      currency: displayCurrency,
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 6,
                    }).format(
                      displayCurrency === "NGN"
                        ? quote.ngnPerCkb
                        : quote.usdPerCkb * UNITS_PER_USD[displayCurrency]
                    ),
                  })}
                </span>
                <span className="font-semibold text-foreground">
                  {quote.amountCkb} CKB ({money(quote.total)}
                  {displayCurrency !== nativeCurrency
                    ? ` · ${new Intl.NumberFormat(intlLocale(lang), {
                        style: "currency",
                        currency: displayCurrency,
                        maximumFractionDigits: 2,
                      }).format(
                        convertMoney(quote.total, nativeCurrency, displayCurrency)
                      )}`
                    : ""}
                  )
                </span>
              </div>
            )}

            {submitError && (
              <p className="text-sm text-destructive" role="alert">
                {submitError}
              </p>
            )}

            {/* Full-Pill CTA Row */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                type="submit"
                size="lg"
                disabled={!canCheckout || submitting}
                className="fibup-press h-12 flex-1 rounded-full text-sm font-semibold"
              >
                {submitting ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <ZapIcon data-icon="inline-start" />
                )}
                {submitting ? dict.creatingInvoice : dict.payWithFiber}
              </Button>

              {product.subCategory === "gift-card" ? (
                <Button
                  type="button"
                  size="lg"
                  variant="secondary"
                  onClick={() => setIsGift((prev) => !prev)}
                  className="fibup-press h-12 rounded-full px-6 text-sm"
                >
                  <GiftIcon data-icon="inline-start" />
                  {isGift ? "Gift added" : "Purchase as gift"}
                </Button>
              ) : (
                familyHref && (
                  <Button
                    size="lg"
                    variant="secondary"
                    render={<Link href={familyHref} />}
                    nativeButton={false}
                    className="fibup-press h-12 rounded-full px-6 text-sm"
                  >
                    <UsersIcon data-icon="inline-start" />
                    Ask family to pay
                  </Button>
                )
              )}
            </div>
          </form>

          <Separator className="my-7" />

          {/* Quiet 3-Item Horizontal Trust Strip */}
          <div className="grid grid-cols-3 gap-4 text-center text-xs text-muted-foreground">
            <div className="flex flex-col items-center gap-1.5">
              <UserCheckIcon className="size-4 text-primary" />
              <span>No Account Required</span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <ZapIcon className="size-4 text-primary" />
              <span>Instant Delivery</span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <ShieldCheckIcon className="size-4 text-primary" />
              <span>Private &amp; Safe</span>
            </div>
          </div>
        </div>
      </div>

      {/* Below the Fold: More in Category & Minimal Details */}
      <section className="mt-20 flex flex-col gap-16 border-t pt-14">
        {siblingProducts.length > 0 && (
          <div className="flex flex-col gap-6">
            <h2 className="text-xl font-bold tracking-tight">
              More in {categoryLabel}
            </h2>
            <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
              {siblingProducts.map((item) => (
                <BrandCard key={item.slug} product={item} />
              ))}
            </div>
          </div>
        )}

        <div className="max-w-2xl">
          <Accordion defaultValue={[]}>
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
      </section>
    </main>
  )
}
