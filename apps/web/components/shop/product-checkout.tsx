"use client"

import { useMemo, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  SANDBOX_NO_RESPONSE_PHONE,
  SANDBOX_PENDING_PHONE,
  SANDBOX_POSTPAID_METER,
  SANDBOX_PREPAID_METER,
  SANDBOX_SMARTCARD,
  SANDBOX_SUCCESS_PHONE,
  SANDBOX_TIMEOUT_PHONE,
  SANDBOX_UNEXPECTED_PHONE,
  type Product,
} from "@workspace/providers/types"
import {
  AlertTriangleIcon,
  BookmarkPlusIcon,
  CheckCircle2Icon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  LinkIcon,
  ShieldCheckIcon,
  TerminalIcon,
  UserCheckIcon,
  UsersIcon,
  ZapIcon,
} from "lucide-react"

import { useDeveloperMode } from "@/components/developer-mode-provider"
import { BrandCard } from "@/components/shop/brand-card"
import { useLocale } from "@/components/locale-provider"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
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
import { toast } from "@/components/ui/toast"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { fill } from "@/lib/i18n/labels"
import { localPhoneDigits } from "@/lib/market-catalog"
import {
  convertMoney,
  formatMoney,
  formatMoneyPrecise,
  UNITS_PER_USD,
  type CountryCode,
  type CurrencyCode,
} from "@/lib/markets"
import type { SerializedSavedRecipient } from "@/lib/serialize"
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

function digitsForOrder(country: CountryCode, raw: string): string {
  if (country === "ng") return normalizeNigerianPhoneDigits(raw)
  return localPhoneDigits(country, raw)
}

const SANDBOX_TEST_NUMBERS = new Set<string>([
  SANDBOX_SUCCESS_PHONE,
  "08099999999",
  SANDBOX_PENDING_PHONE,
  SANDBOX_TIMEOUT_PHONE,
  SANDBOX_NO_RESPONSE_PHONE,
  SANDBOX_UNEXPECTED_PHONE,
])

export function ProductCheckout({
  product,
  ngnPerCkb,
  usdPerCkb,
  prefill,
  initialSavedRecipients,
}: {
  product: StoreProduct
  ngnPerCkb: number
  usdPerCkb: number
  prefill: ProductPrefill
  initialSavedRecipients: SerializedSavedRecipient[]
}) {
  const router = useRouter()
  const { country, lang, currency: displayCurrency, dict, href } = useLocale()
  const { enabled: devMode, toggle: toggleDevMode } = useDeveloperMode()
  const nativeCurrency = productCurrency(product)
  const money = (amount: number, currency: CurrencyCode = nativeCurrency) =>
    formatMoney(amount, currency, lang)
  const moneyPrecise = (
    amount: number,
    currency: CurrencyCode = nativeCurrency
  ) => formatMoneyPrecise(amount, currency, lang)

  const [savedRecipients, setSavedRecipients] = useState<
    SerializedSavedRecipient[]
  >(initialSavedRecipients)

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
    product.denominations?.find((d) => d.code === prefill.variation) ??
    product.denominations?.[1] ??
    product.denominations?.[0]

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
    if (
      product.subCategory === "telco" ||
      product.subCategory === "electricity"
    ) {
      return String(quick ?? 10)
    }
    if (initialPlan) return String(initialPlan.amountNgn)
    if (initialDenom) return String(initialDenom.amountNgn)
    return String(quick ?? 10)
  })

  const [recipient, setRecipient] = useState<string>(
    prefill.recipient?.trim() ?? ""
  )
  const [deliverInMinutes, setDeliverInMinutes] = useState<0 | 2 | 15 | 30>(0)

  const [showSaveBox, setShowSaveBox] = useState(false)
  const [saveLabel, setSaveLabel] = useState("")
  const [savingContact, setSavingContact] = useState(false)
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
    product.category === "phone-refill"
      ? dict.footerRefill
      : product.category === "esim"
        ? dict.footerEsim
        : product.category === "gift-cards"
          ? dict.footerGifts
          : product.category === "bills"
            ? dict.footerBills
            : (STORE_CATEGORIES.find((c) => c.id === product.category)?.label ??
              "Store")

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
    const trimmed = recipient.trim()
    const normalized = digitsForOrder(country, trimmed)
    if (
      SANDBOX_TEST_NUMBERS.has(trimmed) ||
      SANDBOX_TEST_NUMBERS.has(normalized)
    ) {
      return null
    }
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

  const quote =
    effectiveAmountNgn > 0
      ? calculateQuote(effectiveAmountNgn, nativeCurrency, {
          ngnPerCkb,
          usdPerCkb,
        })
      : null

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

  const apiProduct: Product | null =
    product.backendProduct === undefined || product.backendNetwork === undefined
      ? null
      : product.subCategory === "telco"
        ? telcoMode === "data"
          ? "data"
          : "airtime"
        : product.backendProduct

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

  async function handleSaveContact() {
    if (
      !saveLabel.trim() ||
      !recipientValid ||
      !apiProduct ||
      !product.backendNetwork
    ) {
      return
    }
    setSavingContact(true)
    const normalizedRecipient =
      product.subCategory === "telco"
        ? digitsForOrder(country, recipient)
        : recipient.trim()
    try {
      const res = await fetch("/api/recipients", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          label: saveLabel.trim(),
          product: apiProduct,
          network: product.backendNetwork,
          recipient: normalizedRecipient,
          variationCode:
            apiProduct === "airtime"
              ? undefined
              : selectedPlanCode || undefined,
          currency: nativeCurrency,
          defaultAmount:
            effectiveAmountNgn > 0 ? effectiveAmountNgn : undefined,
        }),
      })
      const data = (await res.json()) as {
        recipient?: SerializedSavedRecipient
        error?: string
      }
      if (!res.ok || !data.recipient) {
        toast.add({
          type: "error",
          title: "Could not save contact",
          description: data.error ?? "Please try again.",
        })
        return
      }
      setSavedRecipients((prev) => [
        data.recipient!,
        ...prev.filter((item) => item.id !== data.recipient!.id),
      ])
      toast.add({
        type: "success",
        title: "Contact saved",
        description: `${data.recipient.label} added for quick refills.`,
      })
      setSaveLabel("")
      setShowSaveBox(false)
    } catch {
      toast.add({
        type: "error",
        title: "Could not save contact",
        description: "Network error while saving recipient.",
      })
    } finally {
      setSavingContact(false)
    }
  }

  async function handleVerifyRecipient() {
    if (!product.backendNetwork) return
    setVerifying(true)
    setVerifyState(null)
    try {
      const res = await fetch("/api/verify-recipient", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          product: product.subCategory === "tv" ? "tv" : "electricity",
          network: product.backendNetwork,
          recipient: recipient.trim(),
          variationCode: activePlan?.code,
        }),
      })
      const data = (await res.json()) as {
        valid?: boolean
        customerName?: string
        address?: string
        meterType?: string
        currentBouquet?: string
        message?: string
        error?: string
      }
      if (!res.ok) {
        setVerifyState({
          valid: false,
          message: data.error ?? "Verification failed",
        })
        return
      }
      setVerifyState({
        valid: Boolean(data.valid),
        customerName: data.customerName,
        detail: [data.address, data.meterType, data.currentBouquet]
          .filter(Boolean)
          .join(" · "),
        message: data.message,
      })
    } catch {
      setVerifyState({
        valid: false,
        message: "Network error while verifying recipient.",
      })
    } finally {
      setVerifying(false)
    }
  }

  async function handleCheckoutSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!canCheckout || !quote) return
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
        ? digitsForOrder(country, recipient)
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
          amount: quote.amount,
          currency: nativeCurrency,
          deliverInMinutes:
            devMode && deliverInMinutes > 0 ? deliverInMinutes : undefined,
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
      router.push(href(`${target.pathname}${target.search}`))
    } catch {
      setSubmitError("Network error while creating the Fiber invoice")
    } finally {
      setSubmitting(false)
    }
  }

  let familyHref: string | null = null
  if (product.backendProduct && product.backendNetwork) {
    const params = new URLSearchParams({
      product:
        product.subCategory === "telco" && telcoMode === "data"
          ? "data"
          : product.backendProduct,
      network: product.backendNetwork,
      amount: String(
        quote?.amount ?? (effectiveAmountNgn || product.minAmountNgn || 10)
      ),
      currency: nativeCurrency,
    })
    if (recipient.trim()) {
      params.set(
        "recipient",
        product.subCategory === "telco"
          ? digitsForOrder(country, recipient)
          : recipient.trim()
      )
    }
    if (
      selectedPlanCode &&
      (product.subCategory !== "telco" || telcoMode === "data")
    ) {
      params.set("variation", selectedPlanCode)
    }
    familyHref = href(`/pay?${params.toString()}`)
  }

  const formattedCkbRate = formatMoney(
    displayCurrency === "NGN"
      ? (quote?.ngnPerCkb ?? ngnPerCkb)
      : (quote?.usdPerCkb ?? usdPerCkb) * UNITS_PER_USD[displayCurrency],
    displayCurrency,
    lang,
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 6,
    }
  )

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col px-4 pt-6 pb-20 sm:px-8">
      {/* Main 2-Column Split */}
      <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start lg:gap-14">
        {/* Left: Sticky Brand Showcase + Live Order Summary */}
        <div className="flex flex-col gap-4 lg:sticky lg:top-24">
          <div className="relative flex aspect-4/3 items-center justify-center rounded-3xl border border-border/70 bg-muted/40 p-8 sm:p-12">
            <button
              type="button"
              onClick={handleCopyProductLink}
              aria-label="Copy product link"
              className="fibup-press absolute top-4 right-4 flex size-9 items-center justify-center rounded-full border border-border/70 bg-background/90 text-muted-foreground shadow-2xs transition-colors hover:bg-background hover:text-foreground"
            >
              {copiedLink ? (
                <CheckIcon className="size-4 text-primary" />
              ) : (
                <LinkIcon className="size-4" />
              )}
            </button>

            <div className="aspect-5/3 w-full max-w-88 overflow-hidden rounded-2xl shadow-lg ring-1 ring-foreground/10">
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

          {quote && (
            <div className="hidden flex-col gap-3 rounded-2xl border border-border/70 bg-card p-5 text-xs tabular-nums lg:flex">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">{dict.faceValue}</span>
                <span className="font-medium text-foreground">
                  {money(quote.amount)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Service fee (2%)</span>
                <span className="font-medium text-foreground">
                  {moneyPrecise(quote.fee)}
                </span>
              </div>
              {devMode && deliverInMinutes > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Delivery</span>
                  <span className="font-medium text-foreground">
                    In {deliverInMinutes} min (held)
                  </span>
                </div>
              )}
              <Separator />
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-foreground">
                  Total to pay
                </span>
                <div className="text-right">
                  <div className="font-mono text-lg font-bold text-foreground">
                    {quote.amountCkb} CKB
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {moneyPrecise(quote.total)}
                    {displayCurrency !== nativeCurrency
                      ? ` · ${formatMoney(
                          convertMoney(
                            quote.total,
                            nativeCurrency,
                            displayCurrency
                          ),
                          displayCurrency,
                          lang,
                          { maximumFractionDigits: 2 }
                        )}`
                      : ""}
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {fill(dict.ckbRate, { rate: formattedCkbRate })}
              </p>
            </div>
          )}
        </div>

        {/* Right: Purchase Controls */}
        <div className="flex flex-col">
          {/* Quiet Breadcrumb */}
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Link
              href={href("/")}
              className="transition-colors hover:text-foreground"
            >
              {dict.shop}
            </Link>
            <ChevronRightIcon className="size-3.5" />
            <Link
              href={href(`/?category=${product.category}#catalog`)}
              className="transition-colors hover:text-foreground"
            >
              {categoryLabel}
            </Link>
            <ChevronRightIcon className="size-3.5" />
            <span className="text-foreground">{product.shortName}</span>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <h1 className="text-3xl font-bold tracking-tight">
              {product.name}
            </h1>
            {product.badge && (
              <Badge variant="secondary" className="rounded-full">
                {product.badge}
              </Badge>
            )}
          </div>

          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {product.description}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            <Badge variant="outline" className="rounded-full font-normal">
              Works in {product.country}
            </Badge>
            <Badge variant="outline" className="rounded-full font-normal">
              {product.deliveryMethod}
            </Badge>
          </div>

          <form
            onSubmit={handleCheckoutSubmit}
            className="mt-7 flex flex-col gap-6"
          >
            <FieldGroup className="gap-5">
              {/* Telco: Airtime / Data Switch */}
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
                      {dict.airtimeTab}
                    </ToggleGroupItem>
                    <ToggleGroupItem value="data" className="rounded-full px-5">
                      {dict.dataTab}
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
                          aria-pressed={selected}
                          onClick={() => setSelectedPlanCode(plan.code)}
                          className={cn(
                            "fibup-press flex flex-col items-start gap-0.5 rounded-2xl border p-3.5 text-left transition-colors",
                            selected
                              ? "border-primary bg-accent/55 ring-1 ring-primary/30"
                              : "bg-card hover:bg-muted/40"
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
                    step={1}
                    min={product.minAmountNgn ?? 100}
                    max={product.maxAmountNgn ?? 500000}
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    aria-invalid={!amountValid && amountInput.length > 0}
                    className="h-12 rounded-2xl font-mono text-base tabular-nums"
                  />
                  {!amountValid && amountInput.length > 0 && (
                    <p className="text-xs text-destructive">
                      Enter a whole amount between{" "}
                      {money(product.minAmountNgn ?? 100)} and{" "}
                      {money(product.maxAmountNgn ?? 500000)}.
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {(
                      product.quickAmountsNgn ?? [500, 1000, 2000, 5000, 10000]
                    ).map((amt) => {
                      const selected = effectiveAmountNgn === amt
                      return (
                        <button
                          key={amt}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setAmountInput(String(amt))}
                          className={cn(
                            "fibup-press rounded-full border px-3.5 py-1.5 text-xs font-medium tabular-nums transition-colors",
                            selected
                              ? "border-primary bg-primary text-primary-foreground"
                              : "bg-card text-muted-foreground hover:text-foreground"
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
                            aria-pressed={selected}
                            onClick={() => setSelectedPlanCode(plan.code)}
                            className={cn(
                              "fibup-press flex items-center justify-between gap-2 rounded-2xl border p-3.5 text-left transition-colors",
                              selected
                                ? "border-primary bg-accent/55 ring-1 ring-primary/30"
                                : "bg-card hover:bg-muted/40"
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
                        const formattedPrice = money(plan.amountNgn)
                        const showSublabel =
                          Boolean(plan.sublabel) &&
                          plan.sublabel?.trim() !== formattedPrice &&
                          plan.sublabel?.trim() !== `$${plan.amountNgn}`
                        return (
                          <button
                            key={plan.code}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setSelectedPlanCode(plan.code)}
                            className={cn(
                              "fibup-press flex items-center justify-between gap-2 rounded-2xl border p-3.5 text-left transition-colors",
                              selected
                                ? "border-primary bg-accent/55 ring-1 ring-primary/30"
                                : "bg-card hover:bg-muted/40"
                            )}
                          >
                            <div className="flex flex-col gap-0.5">
                              <span className="text-sm font-medium text-foreground">
                                {plan.label}
                              </span>
                              {showSublabel && (
                                <span className="text-xs text-muted-foreground">
                                  {plan.sublabel}
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
                              {formattedPrice}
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
                          aria-pressed={selected}
                          onClick={() => setSelectedPlanCode(denom.code)}
                          className={cn(
                            "fibup-press flex flex-col items-start gap-0.5 rounded-2xl border p-3 text-left transition-colors",
                            selected
                              ? "border-primary bg-accent/55 ring-1 ring-primary/30"
                              : "bg-card hover:bg-muted/40"
                          )}
                        >
                          <span className="text-sm font-semibold text-foreground tabular-nums">
                            {denom.label}
                          </span>
                          {displayCurrency !== nativeCurrency && (
                            <span className="text-[11px] text-muted-foreground tabular-nums">
                              {formatMoney(
                                convertMoney(
                                  denom.amountNgn,
                                  nativeCurrency,
                                  displayCurrency
                                ),
                                displayCurrency,
                                lang,
                                { maximumFractionDigits: 2 }
                              )}
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </Field>
              )}

              {/* Saved Contacts */}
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
                        if (product.subCategory === "telco") {
                          setTelcoMode(
                            item.product === "data" ? "data" : "airtime"
                          )
                        }
                        if (item.variationCode) {
                          const hasVar =
                            product.dataPlans?.some(
                              (p) => p.code === item.variationCode
                            ) ||
                            product.plans?.some(
                              (p) => p.code === item.variationCode
                            ) ||
                            product.denominations?.some(
                              (d) => d.code === item.variationCode
                            )
                          if (hasVar) {
                            setSelectedPlanCode(item.variationCode)
                          }
                        }
                        if (item.defaultAmount !== null) {
                          setAmountInput(String(item.defaultAmount))
                        }
                        setVerifyState(null)
                      }}
                      className="fibup-press rounded-full border border-border/70 bg-muted/60 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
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
                            : product.slug === "sky-uk"
                              ? "Viewing card number"
                              : product.slug === "canal-plus"
                                ? "Subscriber / card number"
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
                      className="rounded-full"
                    >
                      <BookmarkPlusIcon data-icon="inline-start" />
                      {dict.saveContact}
                    </Button>
                  )}
                </div>

                <InputGroup className="h-12 rounded-2xl">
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
                            : product.slug === "sky-uk"
                              ? "Enter Sky viewing card number"
                              : product.slug === "canal-plus"
                                ? "Enter Canal+ subscriber number"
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
                        {dict.verifyRecipient}
                      </InputGroupButton>
                    </InputGroupAddon>
                  )}
                </InputGroup>
                {!recipientValid && recipient.trim().length > 0 && (
                  <p className="text-xs text-destructive">
                    {product.subCategory === "telco"
                      ? "Enter a valid mobile number for this carrier."
                      : product.subCategory === "esim" ||
                          product.subCategory === "gift-card"
                        ? "Enter a valid email address for delivery."
                        : "Enter a valid 10–16 digit account or meter number."}
                  </p>
                )}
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
                              digitsForOrder(country, recipient)
                            )}`
                          )}
                        />
                      }
                      nativeButton={false}
                      className="rounded-full"
                    >
                      Switch to {carrierMismatch.shortName}
                    </Button>
                  </AlertDescription>
                </Alert>
              )}

              {showSaveBox && (
                <div className="fibup-enter flex items-center gap-2 rounded-2xl border bg-muted/40 p-2.5">
                  <Input
                    aria-label="Contact name"
                    placeholder="Name (e.g. Mom's MTN)"
                    value={saveLabel}
                    onChange={(e) => setSaveLabel(e.target.value)}
                    className="h-9 rounded-xl text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleSaveContact}
                    disabled={!saveLabel.trim() || savingContact}
                    className="rounded-full px-4"
                  >
                    {savingContact && <Spinner data-icon="inline-start" />}
                    Save
                  </Button>
                </div>
              )}

              {verifyState && (
                <Alert
                  variant={verifyState.valid ? "default" : "destructive"}
                  className="fibup-enter"
                >
                  {verifyState.valid ? (
                    <CheckCircle2Icon />
                  ) : (
                    <AlertTriangleIcon />
                  )}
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

              {/* Developer & Sandbox Controls (Developer Mode only) */}
              {devMode && (
                <div className="fibup-enter flex flex-col gap-4 rounded-2xl border border-dashed border-border bg-muted/30 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <TerminalIcon className="size-3.5 text-muted-foreground" />
                      <span>Developer &amp; Sandbox Controls</span>
                    </div>
                    <Badge
                      variant="outline"
                      className="rounded-full text-[10px]"
                    >
                      Sandbox
                    </Badge>
                  </div>

                  {(product.subCategory === "telco" ||
                    product.subCategory === "electricity" ||
                    product.subCategory === "tv") && (
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-medium text-muted-foreground">
                        Test recipients
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        {product.subCategory === "telco" && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setRecipient(SANDBOX_SUCCESS_PHONE)
                                setVerifyState(null)
                              }}
                              className="rounded-full border border-border/70 bg-background px-2.5 py-1 font-mono transition-colors hover:bg-muted hover:text-foreground"
                            >
                              {country === "ng"
                                ? `Success (${SANDBOX_SUCCESS_PHONE})`
                                : `Sandbox success (${SANDBOX_SUCCESS_PHONE})`}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRecipient("08099999999")
                                setVerifyState(null)
                              }}
                              className="rounded-full border border-border/70 bg-background px-2.5 py-1 font-mono transition-colors hover:bg-muted hover:text-foreground"
                            >
                              {country === "ng"
                                ? "Auto-refund (08099999999)"
                                : "Sandbox refund (08099999999)"}
                            </button>
                            {country === "ng" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRecipient(SANDBOX_PENDING_PHONE)
                                  setVerifyState(null)
                                }}
                                className="rounded-full border border-border/70 bg-background px-2.5 py-1 font-mono transition-colors hover:bg-muted hover:text-foreground"
                              >
                                Pending ({SANDBOX_PENDING_PHONE})
                              </button>
                            )}
                          </>
                        )}
                        {product.subCategory === "electricity" && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPlanCode("prepaid")
                                setRecipient(SANDBOX_PREPAID_METER)
                                setVerifyState(null)
                              }}
                              className="rounded-full border border-border/70 bg-background px-2.5 py-1 font-mono transition-colors hover:bg-muted hover:text-foreground"
                            >
                              Prepaid ({SANDBOX_PREPAID_METER})
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPlanCode("postpaid")
                                setRecipient(SANDBOX_POSTPAID_METER)
                                setVerifyState(null)
                              }}
                              className="rounded-full border border-border/70 bg-background px-2.5 py-1 font-mono transition-colors hover:bg-muted hover:text-foreground"
                            >
                              Postpaid ({SANDBOX_POSTPAID_METER})
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRecipient("9999999999999")
                                setVerifyState(null)
                              }}
                              className="rounded-full border border-border/70 bg-background px-2.5 py-1 font-mono transition-colors hover:bg-muted hover:text-foreground"
                            >
                              Auto-refund (9999999999999)
                            </button>
                          </>
                        )}
                        {product.subCategory === "tv" && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setRecipient(SANDBOX_SMARTCARD)
                                setVerifyState(null)
                              }}
                              className="rounded-full border border-border/70 bg-background px-2.5 py-1 font-mono transition-colors hover:bg-muted hover:text-foreground"
                            >
                              Smartcard ({SANDBOX_SMARTCARD})
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRecipient("9999999999")
                                setVerifyState(null)
                              }}
                              className="rounded-full border border-border/70 bg-background px-2.5 py-1 font-mono transition-colors hover:bg-muted hover:text-foreground"
                            >
                              Auto-refund (9999999999)
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Scheduled Delivery Timing */}
                  <Field>
                    <FieldLabel className="inline-flex items-center gap-1.5 text-xs">
                      <ClockIcon className="size-3.5 text-muted-foreground" />
                      Delivery timing
                    </FieldLabel>
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          { value: 0, label: "Deliver now" },
                          { value: 2, label: "+2 min" },
                          { value: 15, label: "+15 min" },
                          { value: 30, label: "+30 min" },
                        ] as const
                      ).map((option) => {
                        const selected = deliverInMinutes === option.value
                        return (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setDeliverInMinutes(option.value)}
                            className={cn(
                              "fibup-press rounded-full border px-3.5 py-1.5 text-xs font-medium tabular-nums transition-colors",
                              selected
                                ? "border-primary bg-primary text-primary-foreground"
                                : "bg-background text-muted-foreground hover:text-foreground"
                            )}
                          >
                            {option.label}
                          </button>
                        )
                      })}
                    </div>
                    {deliverInMinutes > 0 && (
                      <p className="text-xs text-muted-foreground">
                        Payment stays held in flight on Fiber and settles only
                        when delivery runs in {deliverInMinutes} min.
                      </p>
                    )}
                  </Field>
                </div>
              )}
            </FieldGroup>

            {/* Mobile Live Total (desktop uses sticky summary card on left) */}
            {quote && (
              <div className="flex flex-col gap-1 rounded-2xl border border-border/70 bg-card px-4 py-3 text-xs text-muted-foreground tabular-nums lg:hidden">
                <div className="flex items-center justify-between gap-2">
                  <span>{fill(dict.ckbRate, { rate: formattedCkbRate })}</span>
                  <span className="font-mono font-semibold text-foreground">
                    {quote.amountCkb} CKB
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span>
                    {money(quote.amount)} + {moneyPrecise(quote.fee)} fee
                  </span>
                  <span>
                    {moneyPrecise(quote.total)}
                    {displayCurrency !== nativeCurrency
                      ? ` · ${formatMoney(
                          convertMoney(
                            quote.total,
                            nativeCurrency,
                            displayCurrency
                          ),
                          displayCurrency,
                          lang,
                          { maximumFractionDigits: 2 }
                        )}`
                      : ""}
                  </span>
                </div>
              </div>
            )}

            {submitError && (
              <Alert variant="destructive">
                <AlertDescription>{submitError}</AlertDescription>
              </Alert>
            )}

            {/* Full-Pill CTA Row */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                type="submit"
                size="lg"
                disabled={!canCheckout || submitting}
                className="fibup-press h-12 flex-1 rounded-full text-sm font-semibold shadow-sm"
              >
                {submitting ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <ZapIcon data-icon="inline-start" />
                )}
                {submitting ? dict.creatingInvoice : dict.payWithFiber}
              </Button>

              {familyHref && (
                <Button
                  size="lg"
                  variant="secondary"
                  render={<Link href={familyHref} />}
                  nativeButton={false}
                  className="fibup-press h-12 rounded-full px-6 text-sm"
                >
                  <UsersIcon data-icon="inline-start" />
                  {dict.askFamilyPay}
                </Button>
              )}
            </div>
          </form>

          <Separator className="my-7" />

          {/* Quiet 3-Item Trust Strip */}
          <div className="grid grid-cols-3 gap-4 text-center text-xs text-muted-foreground">
            <div className="flex flex-col items-center gap-1.5">
              <UserCheckIcon className="size-4 text-primary" />
              <span>{dict.trustNoAccount}</span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <ZapIcon className="size-4 text-primary" />
              <span>{dict.trustInstant}</span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <ShieldCheckIcon className="size-4 text-primary" />
              <span>Auto-Refund Protection</span>
            </div>
          </div>

          {/* Quiet Developer Tools Inline Row */}
          <div className="mt-5 flex items-center justify-between border-t border-border/60 pt-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <TerminalIcon className="size-3.5 text-muted-foreground/80" />
              <span>Developer tools: {devMode ? "On" : "Off"}</span>
            </div>
            <button
              type="button"
              onClick={toggleDevMode}
              className="rounded-full border border-border/80 px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-border hover:text-foreground"
            >
              {devMode ? "Disable" : "Enable"}
            </button>
          </div>
        </div>
      </div>

      {/* Below the Fold: More in Category & Details */}
      <section className="mt-20 flex flex-col gap-14 border-t border-border/70 pt-14">
        {siblingProducts.length > 0 && (
          <div className="flex flex-col gap-6">
            <h2 className="text-xl font-bold tracking-tight">
              More in {categoryLabel}
            </h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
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
                  "Enter the phone number, choose an airtime amount or data bundle, and pay the Fiber invoice. Credit lands directly on the recipient's line within seconds."}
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
