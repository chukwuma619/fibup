"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { MAX_ORDER_AMOUNT_NGN } from "@workspace/db/limits"
import {
  OPERATORS_BY_PRODUCT,
  PRODUCT_CATALOG,
  SANDBOX_PRESETS,
  operatorLabel,
  variationsForSelection,
  type SandboxPreset,
} from "@workspace/providers/catalog"
import {
  isNetworkForProduct,
  isProduct,
  type Network,
  type Product,
} from "@workspace/providers/types"
import {
  BookmarkPlusIcon,
  CheckCircle2Icon,
  ClockIcon,
  LockIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UsersIcon,
  ZapIcon,
} from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  formatNgn,
  type SerializedNodeLiquidity,
  type SerializedPriceTick,
  type SerializedSavedRecipient,
} from "@/lib/serialize"

type QuotePreview = {
  quote: {
    amountNgn: number
    feeNgn: number
    totalNgn: number
    spread: number
    ngnPerCkb: number
    amountShannons: string
    amountCkb: string
    quoteExpiresAt: string
    rateLabel: string
  }
  hasCapacity: boolean | null
  liquidity: SerializedNodeLiquidity | null
}

type VerifyState = {
  valid: boolean
  customerName?: string
  address?: string
  meterType?: string
  currentBouquet?: string
  message?: string
}

export type InitialPrefill = {
  product?: string
  network?: string
  recipient?: string
  variation?: string
  amount?: string
}

const SCHEDULE_OPTIONS = [
  { value: "0", label: "Now" },
  { value: "5", label: "+5m" },
  { value: "15", label: "+15m" },
  { value: "30", label: "+30m" },
  { value: "45", label: "+45m" },
] as const

const QUICK_NGN = [500, 1000, 2000, 5000] as const

function initialSelection(prefill: InitialPrefill): {
  product: Product
  network: Network
  recipient: string
  variationCode: string
  amountNgn: number
} {
  const product: Product =
    prefill.product && isProduct(prefill.product) ? prefill.product : "airtime"
  const operators = OPERATORS_BY_PRODUCT[product]
  const networkCandidate = prefill.network as Network | undefined
  const network =
    networkCandidate && isNetworkForProduct(product, networkCandidate)
      ? networkCandidate
      : (operators[0]?.id ?? "mtn")
  const variations = variationsForSelection(product, network)
  const variationCode =
    prefill.variation &&
    variations.some((item) => item.code === prefill.variation)
      ? prefill.variation
      : (variations[0]?.code ?? "")
  const parsedAmount = Number(prefill.amount)
  const amountNgn =
    Number.isSafeInteger(parsedAmount) && parsedAmount > 0
      ? parsedAmount
      : (variations.find((item) => item.code === variationCode)?.amountNgn ??
        500)
  return {
    product,
    network,
    recipient: prefill.recipient?.trim() || "08011111111",
    variationCode,
    amountNgn,
  }
}

export function CheckoutFlow({
  initialTick,
  initialLiquidity,
  initialRecipients,
  demoBuyerEnabled,
  prefill,
}: {
  initialTick: SerializedPriceTick | null
  initialLiquidity: SerializedNodeLiquidity | null
  initialRecipients: SerializedSavedRecipient[]
  demoBuyerEnabled: boolean
  prefill: InitialPrefill
}) {
  const router = useRouter()
  const seed = useMemo(() => initialSelection(prefill), [prefill])

  const [product, setProduct] = useState<Product>(seed.product)
  const [network, setNetwork] = useState<Network>(seed.network)
  const [recipient, setRecipient] = useState(seed.recipient)
  const [variationCode, setVariationCode] = useState(seed.variationCode)
  const [amountInput, setAmountInput] = useState(String(seed.amountNgn))
  const [deliverMinutes, setDeliverMinutes] = useState("0")

  const [recipients, setRecipients] =
    useState<SerializedSavedRecipient[]>(initialRecipients)
  const [saveLabel, setSaveLabel] = useState("")
  const [showSaveBox, setShowSaveBox] = useState(false)

  const [verifyState, setVerifyState] = useState<VerifyState | null>(null)
  const [verifying, setVerifying] = useState(false)

  const [quote, setQuote] = useState<QuotePreview | null>(null)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const productMeta = useMemo(
    () => PRODUCT_CATALOG.find((p) => p.id === product) ?? PRODUCT_CATALOG[0]!,
    [product]
  )
  const operators = OPERATORS_BY_PRODUCT[product]
  const variations = useMemo(
    () => variationsForSelection(product, network),
    [product, network]
  )
  const amountNgn = Number(amountInput)
  const recipientValid =
    product === "esim" || product === "gift-card"
      ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient.trim())
      : /^\d{10,16}$/.test(recipient.trim())
  const amountValid =
    Number.isSafeInteger(amountNgn) &&
    amountNgn > 0 &&
    amountNgn <= MAX_ORDER_AMOUNT_NGN

  function switchProduct(next: Product) {
    setProduct(next)
    const nextOps = OPERATORS_BY_PRODUCT[next]
    const nextNetwork = nextOps[0]?.id ?? "mtn"
    setNetwork(nextNetwork)
    const nextVars = variationsForSelection(next, nextNetwork)
    const firstVar = nextVars[0]
    setVariationCode(firstVar?.code ?? "")
    if (firstVar?.amountNgn !== undefined) {
      setAmountInput(String(firstVar.amountNgn))
    }
    setVerifyState(null)
    setSubmitError(null)
    if (next === "airtime" || next === "data") {
      setRecipient("08011111111")
    } else if (next === "electricity") {
      setRecipient("1111111111111")
    } else if (next === "esim" || next === "gift-card") {
      setRecipient("buyer@example.com")
    } else {
      setRecipient("1212121212")
    }
  }

  function switchNetwork(next: Network) {
    setNetwork(next)
    const nextVars = variationsForSelection(product, next)
    const firstVar = nextVars[0]
    setVariationCode(firstVar?.code ?? "")
    if (firstVar?.amountNgn !== undefined) {
      setAmountInput(String(firstVar.amountNgn))
    }
    setVerifyState(null)
  }

  function switchVariation(code: string) {
    setVariationCode(code)
    const match = variations.find((v) => v.code === code)
    if (match?.amountNgn !== undefined) {
      setAmountInput(String(match.amountNgn))
    }
    setVerifyState(null)
  }

  function applyPreset(preset: SandboxPreset) {
    setProduct(preset.product)
    setNetwork(preset.network)
    setRecipient(preset.recipient)
    setVariationCode(preset.variationCode ?? "")
    setAmountInput(String(preset.amountNgn))
    setVerifyState(null)
    setSubmitError(null)
  }

  function applySavedRecipient(item: SerializedSavedRecipient) {
    setProduct(item.product)
    setNetwork(item.network)
    setRecipient(item.recipient)
    setVariationCode(item.variationCode ?? "")
    if (item.defaultAmount !== null) {
      setAmountInput(String(item.defaultAmount))
    }
    setVerifyState(null)
  }

  useEffect(() => {
    if (!recipientValid || !amountValid) return
    if (product !== "airtime" && variationCode.trim().length === 0) return

    let cancelled = false
    const timer = setTimeout(() => {
      void fetch("/api/quote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          product,
          network,
          recipient: recipient.trim(),
          variationCode: product === "airtime" ? undefined : variationCode,
          amount: amountNgn,
          currency: "NGN",
        }),
      })
        .then(async (res) => {
          const data = (await res.json()) as QuotePreview & { error?: string }
          if (cancelled) return
          if (!res.ok) {
            setQuote(null)
            setQuoteError(data.error ?? "Quote unavailable")
          } else {
            setQuote(data)
            setQuoteError(null)
          }
        })
        .catch(() => {
          if (!cancelled) setQuoteError("Could not reach pricing service")
        })
    }, 180)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [
    product,
    network,
    recipient,
    variationCode,
    amountNgn,
    recipientValid,
    amountValid,
  ])

  async function handleVerifyRecipient() {
    if (product !== "electricity" && product !== "tv") return
    setVerifying(true)
    setVerifyState(null)
    try {
      const res = await fetch("/api/verify-recipient", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          product,
          network,
          recipient: recipient.trim(),
          variationCode,
        }),
      })
      const data = (await res.json()) as VerifyState & { error?: string }
      if (!res.ok) {
        setVerifyState({ valid: false, message: data.error ?? "Verify failed" })
      } else {
        setVerifyState(data)
      }
    } catch {
      setVerifyState({
        valid: false,
        message: "Verification request failed",
      })
    } finally {
      setVerifying(false)
    }
  }

  async function handleSaveRecipient() {
    if (!saveLabel.trim()) return
    try {
      const res = await fetch("/api/recipients", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          label: saveLabel.trim(),
          product,
          network,
          recipient: recipient.trim(),
          variationCode: product === "airtime" ? undefined : variationCode,
          currency: "NGN",
          defaultAmount: amountValid ? amountNgn : undefined,
        }),
      })
      const data = (await res.json()) as {
        recipient?: SerializedSavedRecipient
        error?: string
      }
      if (res.ok && data.recipient) {
        setRecipients((prev) => [data.recipient!, ...prev])
        setSaveLabel("")
        setShowSaveBox(false)
      } else {
        setSubmitError(data.error ?? "Could not save recipient")
      }
    } catch {
      setSubmitError("Could not save recipient")
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setSubmitError(null)
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          product,
          network,
          recipient: recipient.trim(),
          variationCode: product === "airtime" ? undefined : variationCode,
          amount: amountNgn,
          currency: "NGN",
          deliverInMinutes: Number(deliverMinutes) || 0,
        }),
      })
      const data = (await res.json()) as {
        orderUrl?: string
        error?: string
      }
      if (!res.ok || !data.orderUrl) {
        setSubmitError(data.error ?? "Could not create order")
      } else {
        router.push(data.orderUrl)
      }
    } catch {
      setSubmitError("Network error while creating order")
    } finally {
      setSubmitting(false)
    }
  }

  const operatorItems = operators.map((op) => ({
    label: op.label,
    value: op.id,
  }))
  const variationItems = variations.map((v) => ({
    label: v.label,
    value: v.code,
  }))

  const familyHref = useMemo(() => {
    const params = new URLSearchParams({
      product,
      network,
      recipient: recipient.trim(),
      amount: String(amountValid ? amountNgn : 500),
    })
    if (product !== "airtime" && variationCode) {
      params.set("variation", variationCode)
    }
    return `/pay?${params.toString()}`
  }, [product, network, recipient, amountValid, amountNgn, variationCode])

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6">
      {/* Hero Banner */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">
            <LockIcon data-icon="inline-start" />
            Pay-on-Delivery Hold Invoices
          </Badge>
          <Badge variant="outline">Mock delivery for now</Badge>
          {demoBuyerEnabled && (
            <Badge variant="outline">Hosted Testnet Demo Wallet Ready</Badge>
          )}
        </div>
        <h1 className="max-w-3xl text-2xl font-semibold tracking-tight sm:text-3xl">
          Top up Nigerian airtime, data, electricity &amp; TV — your CKB moves
          only after delivery confirms.
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Pay a Fiber hold invoice from Fiber Studio (or test live with one
          click). Delivery is mocked for now; later, Fibup can partner with
          providers to fulfill these services. If delivery fails or times out,
          Fibup cancels the invoice and your HTLC fails back automatically.
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.25fr_0.9fr]">
        {/* Left: Main Checkout Card */}
        <Card>
          <CardHeader>
            <CardTitle>Create Top-Up Quote</CardTitle>
            <CardDescription>{productMeta.description}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            {/* Sandbox Presets */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5 font-medium text-foreground">
                  <SparklesIcon className="size-3.5 text-primary" />
                  1-Click Sandbox Presets
                </span>
                <span>Test settle, auto-refund, or meter token flows</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SANDBOX_PRESETS.map((preset) => (
                  <Button
                    key={preset.id}
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => applyPreset(preset)}
                    className="fibup-press"
                  >
                    {preset.label}
                    <Badge
                      variant="secondary"
                      className="ml-1 px-1.5 text-[10px]"
                    >
                      {preset.badge}
                    </Badge>
                  </Button>
                ))}
              </div>
            </div>

            {recipients.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Saved Recipients
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {recipients.map((item) => (
                    <Button
                      key={item.id}
                      type="button"
                      size="xs"
                      variant="secondary"
                      onClick={() => applySavedRecipient(item)}
                      className="fibup-press"
                    >
                      {item.label} · {operatorLabel(item.network)}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            <Separator />

            <form onSubmit={handleSubmit} className="flex flex-col gap-6">
              <FieldGroup>
                {/* Product Picker */}
                <Field>
                  <FieldLabel>Service</FieldLabel>
                  <ToggleGroup
                    value={[product]}
                    onValueChange={(values) => {
                      const next = values[0]
                      if (next && isProduct(next)) switchProduct(next)
                    }}
                    variant="outline"
                    className="flex w-full flex-wrap"
                  >
                    {PRODUCT_CATALOG.map((entry) => (
                      <ToggleGroupItem
                        key={entry.id}
                        value={entry.id}
                        className="flex-1"
                      >
                        {entry.label}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </Field>

                {/* Operator & Plan Grid */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel>Operator / Provider</FieldLabel>
                    <Select
                      items={operatorItems}
                      value={network}
                      onValueChange={(value) => {
                        if (value) switchNetwork(value as Network)
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {operatorItems.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  {product !== "airtime" && (
                    <Field>
                      <FieldLabel>
                        {product === "electricity"
                          ? "Meter Type"
                          : product === "tv"
                            ? "Bouquet"
                            : product === "gift-card"
                              ? "Denomination"
                              : product === "esim"
                                ? "eSIM Plan"
                                : "Data Plan"}
                      </FieldLabel>
                      <Select
                        items={variationItems}
                        value={variationCode}
                        onValueChange={(value) => {
                          if (value) switchVariation(value)
                        }}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {variationItems.map((item) => (
                              <SelectItem key={item.value} value={item.value}>
                                {item.label}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                  )}
                </div>

                {/* Recipient Number / Meter */}
                <Field data-invalid={!recipientValid && recipient.length > 0}>
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="checkout-recipient">
                      {productMeta.recipientLabel}
                    </FieldLabel>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setShowSaveBox((v) => !v)}
                    >
                      <BookmarkPlusIcon data-icon="inline-start" />
                      Save Recipient
                    </Button>
                  </div>
                  <InputGroup>
                    <InputGroupInput
                      id="checkout-recipient"
                      value={recipient}
                      onChange={(e) => {
                        setRecipient(e.target.value)
                        setVerifyState(null)
                      }}
                      placeholder={productMeta.recipientPlaceholder}
                      aria-invalid={!recipientValid && recipient.length > 0}
                      className="font-mono"
                    />
                    {(product === "electricity" || product === "tv") && (
                      <InputGroupAddon align="inline-end">
                        <InputGroupButton
                          type="button"
                          onClick={handleVerifyRecipient}
                          disabled={!recipientValid || verifying}
                        >
                          {verifying ? (
                            <Spinner data-icon="inline-start" />
                          ) : null}
                          Verify
                        </InputGroupButton>
                      </InputGroupAddon>
                    )}
                  </InputGroup>
                  <FieldDescription>
                    Enter 10–16 digits (e.g. sandbox{" "}
                    <code className="font-mono">
                      {productMeta.recipientPlaceholder}
                    </code>
                    ).
                  </FieldDescription>
                </Field>

                {showSaveBox && (
                  <div className="flex items-center gap-2 rounded-2xl border bg-muted/40 p-3">
                    <Input
                      placeholder="Label (e.g. Mom's MTN, Lagos Meter)"
                      value={saveLabel}
                      onChange={(e) => setSaveLabel(e.target.value)}
                      className="h-8 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={handleSaveRecipient}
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
                        : "Verification Failed"}
                    </AlertTitle>
                    <AlertDescription>
                      {verifyState.valid
                        ? [
                            verifyState.address,
                            verifyState.meterType,
                            verifyState.currentBouquet,
                          ]
                            .filter(Boolean)
                            .join(" · ")
                        : verifyState.message}
                    </AlertDescription>
                  </Alert>
                )}

                {/* Amount Input */}
                <Field data-invalid={!amountValid && amountInput.length > 0}>
                  <FieldLabel htmlFor="checkout-amount">
                    Amount (NGN)
                  </FieldLabel>
                  <Input
                    id="checkout-amount"
                    type="number"
                    min={50}
                    step={1}
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    aria-invalid={!amountValid && amountInput.length > 0}
                    className="font-mono tabular-nums"
                  />
                  {amountInput.length > 0 && !amountValid ? (
                    <p className="text-xs text-destructive">
                      Enter a whole naira amount up to{" "}
                      {MAX_ORDER_AMOUNT_NGN.toLocaleString("en-NG")}.
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {QUICK_NGN.map((presetAmt) => (
                      <Button
                        key={presetAmt}
                        type="button"
                        size="xs"
                        variant={
                          amountNgn === presetAmt ? "secondary" : "outline"
                        }
                        onClick={() => setAmountInput(String(presetAmt))}
                        className="fibup-press tabular-nums"
                      >
                        {formatNgn(presetAmt)}
                      </Button>
                    ))}
                  </div>
                </Field>

                {/* Schedule Hold Delivery */}
                <Field>
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel className="flex items-center gap-1.5">
                      <ClockIcon className="size-3.5 text-muted-foreground" />
                      Schedule Delivery (Hold in Flight)
                    </FieldLabel>
                    <span className="text-xs text-muted-foreground">
                      Up to +45m inside Fiber&apos;s 79m window
                    </span>
                  </div>
                  <ToggleGroup
                    value={[deliverMinutes]}
                    onValueChange={(vals) => {
                      if (vals[0] !== undefined) setDeliverMinutes(vals[0])
                    }}
                    variant="outline"
                    size="sm"
                    className="flex w-full flex-wrap"
                  >
                    {SCHEDULE_OPTIONS.map((opt) => (
                      <ToggleGroupItem
                        key={opt.value}
                        value={opt.value}
                        className="flex-1"
                      >
                        {opt.label}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </Field>
              </FieldGroup>

              {/* Quote Summary Box */}
              <div className="rounded-2xl border bg-muted/40 p-4">
                {quote ? (
                  <div className="flex flex-col gap-2 text-sm tabular-nums">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">
                        Top-up + 2% spread
                      </span>
                      <span>
                        {formatNgn(quote.quote.amountNgn)} +{" "}
                        {formatNgn(quote.quote.feeNgn)} ={" "}
                        <strong>{formatNgn(quote.quote.totalNgn)}</strong>
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">
                        Payable in Fiber testnet CKB
                      </span>
                      <span className="text-lg font-semibold">
                        {quote.quote.amountCkb} CKB
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>
                        1 CKB = ₦{quote.quote.ngnPerCkb.toFixed(4)} (
                        {quote.quote.rateLabel})
                      </span>
                      {quote.hasCapacity !== null && (
                        <Badge
                          variant={
                            quote.hasCapacity ? "secondary" : "destructive"
                          }
                        >
                          {quote.hasCapacity
                            ? `Inbound ready (${quote.liquidity?.maxInboundCkb} CKB)`
                            : `Insufficient inbound (${quote.liquidity?.maxInboundCkb ?? "0"} CKB)`}
                        </Badge>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {quoteError ??
                      "Enter recipient and amount to preview live CKB/NGN quote."}
                  </p>
                )}
              </div>

              {submitError && (
                <Alert variant="destructive">
                  <AlertDescription>{submitError}</AlertDescription>
                </Alert>
              )}

              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="submit"
                  size="lg"
                  disabled={
                    submitting ||
                    !recipientValid ||
                    !amountValid ||
                    quote === null ||
                    quote.hasCapacity === false
                  }
                  className="fibup-press flex-1"
                >
                  {submitting ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <ZapIcon data-icon="inline-start" />
                  )}
                  Lock 10-Min Quote &amp; Generate Hold Invoice
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  render={<Link href={familyHref} />}
                  nativeButton={false}
                >
                  <UsersIcon data-icon="inline-start" />
                  Family Link
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Right: Market Feed + Hold Guarantee */}
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base">
                  Live Rate &amp; Node Liquidity
                </CardTitle>
                <Badge variant={initialTick ? "secondary" : "destructive"}>
                  {initialTick ? "Live Cross-Check" : "Worker Syncing"}
                </Badge>
              </div>
              <CardDescription>
                Synced by <code className="font-mono">apps/worker</code> via
                CoinGecko CKB/NGN &amp; Binance CKBUSDT (&lt;5% spread check).
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">CoinGecko CKB/NGN</span>
                <span className="font-mono font-medium">
                  {initialTick
                    ? `₦${initialTick.coingeckoNgn.toFixed(4)}`
                    : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">
                  Binance implied CKB/NGN
                </span>
                <span className="font-mono font-medium">
                  {initialTick
                    ? `₦${initialTick.impliedBinanceNgn.toFixed(4)}`
                    : "—"}
                </span>
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">
                  Max single hold capacity
                </span>
                <span className="font-mono font-medium">
                  {initialLiquidity
                    ? `${initialLiquidity.maxInboundCkb} CKB`
                    : "Pending check"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">
                  Ready Fiber channels
                </span>
                <span className="font-mono font-medium">
                  {initialLiquidity ? initialLiquidity.readyChannels : "—"}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheckIcon className="size-4 text-primary" />
                Why Fiber Hold Invoices Matter
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-xs leading-relaxed text-muted-foreground">
              <p>
                <strong className="text-foreground">
                  1. No pre-settlement trap.
                </strong>{" "}
                Ordinary Lightning/Fiber stores capture your payment before
                calling the telco. If the top-up fails, you are stuck chasing
                store credit.
              </p>
              <p>
                <strong className="text-foreground">
                  2. Atomic pay-on-delivery.
                </strong>{" "}
                Fibup keeps the preimage off the Fiber node. Your wallet stays{" "}
                <em>Inflight</em> until the provider confirms delivery (or
                issues your 20-digit meter token).
              </p>
              <p>
                <strong className="text-foreground">
                  3. Cryptographic proof.
                </strong>{" "}
                Only after delivery does Fibup call{" "}
                <code className="font-mono">settle_invoice</code>, revealing the
                preimage so anyone can verify{" "}
                <code className="font-mono">
                  ckb_hash(preimage) == payment_hash
                </code>
                .
              </p>
            </CardContent>
            <CardFooter className="border-t pt-4">
              <Button
                variant="ghost"
                size="sm"
                render={<Link href="/evidence" />}
                nativeButton={false}
              >
                Inspect architecture &amp; threat model →
              </Button>
            </CardFooter>
          </Card>
        </div>
      </div>
    </main>
  )
}
