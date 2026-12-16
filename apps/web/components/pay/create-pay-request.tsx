"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { MAX_ORDER_AMOUNT_USD } from "@workspace/db/limits"
import { PRODUCT_CATALOG } from "@workspace/providers/catalog"
import {
  isProduct,
  type Network,
  type Product,
} from "@workspace/providers/types"
import {
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  MessageCircleIcon,
  UsersIcon,
} from "lucide-react"

import { useLocale } from "@/components/locale-provider"
import { Alert, AlertDescription } from "@/components/ui/alert"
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
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { localPhoneDigits } from "@/lib/market-catalog"
import {
  formatMoney,
  isCurrency,
  type CountryCode,
  type CurrencyCode,
  type LanguageCode,
  type LiveRates,
} from "@/lib/markets"
import { type SerializedPayRequest } from "@/lib/serialize"
import {
  brandLabelForOrder,
  normalizeNigerianPhoneDigits,
  phonePlaceholder,
  productCurrency,
  productDisplayName,
  productsForCountry,
  type StoreProduct,
} from "@/lib/store-catalog"

type LocalVariationOption = {
  code: string
  label: string
  sublabel?: string
  amount?: number
}

function storeProductsForService(
  country: CountryCode,
  product: Product
): StoreProduct[] {
  const pool = productsForCountry(country)
  return pool.filter((item) => {
    if (!item.backendNetwork) return false
    switch (product) {
      case "airtime":
        return item.subCategory === "telco"
      case "data":
        return item.subCategory === "telco" && (item.dataPlans?.length ?? 0) > 0
      case "electricity":
        return item.subCategory === "electricity"
      case "tv":
        return item.subCategory === "tv"
      case "esim":
        return item.subCategory === "esim"
      case "gift-card":
        return item.subCategory === "gift-card"
    }
  })
}

function variationsForStoreProduct(
  item: StoreProduct | undefined,
  product: Product
): LocalVariationOption[] {
  if (!item || product === "airtime") return []
  if (product === "data") {
    return (item.dataPlans ?? []).map((p) => ({
      code: p.code,
      label: p.label,
      sublabel: p.sublabel,
      amount: p.amountNgn,
    }))
  }
  if (product === "gift-card") {
    return (item.denominations ?? []).map((d) => ({
      code: d.code,
      label: d.label,
      amount: d.amountNgn,
    }))
  }
  return (item.plans ?? []).map((p) => ({
    code: p.code,
    label: p.label,
    sublabel: p.sublabel,
    amount: product === "electricity" ? undefined : p.amountNgn,
  }))
}

function capForCurrency(currency: CurrencyCode, rates: LiveRates): number {
  if (currency === "USD") return MAX_ORDER_AMOUNT_USD
  const fiatRate = rates[currency]
  const usdRate = rates.USD
  if (!Number.isFinite(fiatRate) || fiatRate <= 0 || usdRate <= 0) {
    return MAX_ORDER_AMOUNT_USD
  }
  return Math.max(1, Math.floor(MAX_ORDER_AMOUNT_USD * (fiatRate / usdRate)))
}

function cleanRecipient(
  country: CountryCode,
  product: Product,
  raw: string
): string {
  const trimmed = raw.trim()
  if (product === "esim" || product === "gift-card") {
    return trimmed
  }
  if (product === "airtime" || product === "data") {
    return country === "ng"
      ? normalizeNigerianPhoneDigits(trimmed)
      : localPhoneDigits(country, trimmed)
  }
  return trimmed.replace(/\D/g, "")
}

function formatVariationLabel(
  variation: LocalVariationOption,
  currency: CurrencyCode,
  lang: LanguageCode
): string {
  const base = variation.sublabel
    ? `${variation.label} (${variation.sublabel})`
    : variation.label
  if (variation.amount === undefined) return base
  const formattedAmount = formatMoney(variation.amount, currency, lang)
  const dollarAmount = `$${variation.amount}`
  if (
    base === formattedAmount ||
    base.includes(formattedAmount) ||
    (currency === "USD" && base.includes(dollarAmount))
  ) {
    return base
  }
  return `${base} — ${formattedAmount}`
}

export function CreatePayRequest({
  prefill,
  rates,
}: {
  prefill: {
    product?: string
    network?: string
    recipient?: string
    variation?: string
    amount?: string
    currency?: string
  }
  rates: LiveRates
}) {
  const { country, dict, href, lang } = useLocale()
  const supportedProducts = useMemo(
    () =>
      PRODUCT_CATALOG.filter(
        (p) => storeProductsForService(country, p.id).length > 0
      ),
    [country]
  )
  const requestedProduct: Product =
    prefill.product && isProduct(prefill.product) ? prefill.product : "airtime"
  const initialProduct: Product =
    storeProductsForService(country, requestedProduct).length > 0
      ? requestedProduct
      : (supportedProducts[0]?.id ?? "airtime")
  const initialPool = storeProductsForService(country, initialProduct)
  const prefillCurrency = isCurrency(prefill.currency)
    ? prefill.currency
    : undefined
  const initialStore =
    initialPool.find(
      (item) =>
        item.backendNetwork === prefill.network &&
        (!prefillCurrency || productCurrency(item) === prefillCurrency)
    ) ??
    initialPool.find((item) => item.backendNetwork === prefill.network) ??
    initialPool[0]
  const initialVars = variationsForStoreProduct(initialStore, initialProduct)
  const initialVar =
    initialVars.find((v) => v.code === prefill.variation) ?? initialVars[0]
  const initialCurrency = initialStore
    ? productCurrency(initialStore)
    : (prefillCurrency ?? "NGN")

  const [requesterName, setRequesterName] = useState("")
  const [note, setNote] = useState("")
  const [product, setProduct] = useState<Product>(initialProduct)
  const [selectedSlug, setSelectedSlug] = useState<string>(
    initialStore?.slug ?? ""
  )
  const [recipient, setRecipient] = useState(prefill.recipient?.trim() || "")
  const [variationCode, setVariationCode] = useState(initialVar?.code ?? "")
  const [amountInput, setAmountInput] = useState(
    prefill.amount ||
      String(
        initialVar?.amount ??
          initialStore?.quickAmountsNgn?.[0] ??
          initialStore?.minAmountNgn ??
          (initialCurrency === "NGN" ? 2000 : 10)
      )
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<SerializedPayRequest | null>(null)
  const [copied, setCopied] = useState(false)

  const storeOptions = useMemo(
    () => storeProductsForService(country, product),
    [country, product]
  )
  const activeStore =
    storeOptions.find((item) => item.slug === selectedSlug) ?? storeOptions[0]
  const network: Network = activeStore?.backendNetwork ?? "mtn"
  const faceCurrency: CurrencyCode = activeStore
    ? productCurrency(activeStore)
    : (prefillCurrency ?? "NGN")
  const amountCap = capForCurrency(faceCurrency, rates)

  const variations = useMemo(
    () => variationsForStoreProduct(activeStore, product),
    [activeStore, product]
  )

  function applyStoreSelection(nextProduct: Product, nextStore?: StoreProduct) {
    setSelectedSlug(nextStore?.slug ?? "")
    const vars = variationsForStoreProduct(nextStore, nextProduct)
    setVariationCode(vars[0]?.code ?? "")
    const nextCurrency = nextStore ? productCurrency(nextStore) : "NGN"
    const nextAmount =
      vars[0]?.amount ??
      nextStore?.quickAmountsNgn?.[0] ??
      nextStore?.minAmountNgn ??
      (nextCurrency === "NGN" ? 2000 : 10)
    setAmountInput(String(nextAmount))
  }

  function switchProduct(next: Product) {
    setProduct(next)
    const nextPool = storeProductsForService(country, next)
    applyStoreSelection(next, nextPool[0])
    setRecipient("")
  }

  const isFixedPrice =
    product === "data" ||
    product === "tv" ||
    product === "esim" ||
    product === "gift-card"
  const minAmount = faceCurrency === "NGN" ? 50 : 1
  const amount = Number(amountInput)
  const amountValid =
    Number.isSafeInteger(amount) && amount >= minAmount && amount <= amountCap

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!amountValid) {
      setError(
        faceCurrency === "NGN"
          ? `Enter a whole naira amount up to ${amountCap.toLocaleString("en-NG")}.`
          : `Enter a whole ${faceCurrency} amount up to ${amountCap.toLocaleString("en-US")}.`
      )
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await fetch("/api/pay-requests", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          requesterName,
          note: note.trim() || undefined,
          product,
          network,
          recipient: cleanRecipient(country, product, recipient),
          variationCode: product === "airtime" ? undefined : variationCode,
          amount: Number(amountInput),
          currency: faceCurrency,
        }),
      })
      const data = (await res.json()) as {
        payRequest?: SerializedPayRequest
        error?: string
      }
      if (!res.ok || !data.payRequest) {
        setError(data.error ?? "Could not create request link")
      } else {
        setCreated(data.payRequest)
      }
    } catch {
      setError("Failed to create pay request")
    } finally {
      setBusy(false)
    }
  }

  const shareOrigin =
    typeof window !== "undefined" ? window.location.origin : ""
  const shareUrl = created
    ? `${shareOrigin}${href(`/pay/${created.slug}`)}`
    : ""
  const createdBrand = created
    ? brandLabelForOrder(created.product, created.network, created.currency)
    : ""
  const whatsappHref = created
    ? `https://wa.me/?text=${encodeURIComponent(
        `Hi! Could you help cover this ${formatMoney(created.amount, isCurrency(created.currency) ? created.currency : faceCurrency, lang)} ${createdBrand} ${created.product} top-up for ${created.requesterName}? Pay in CKB over Fiber (auto-refunds if delivery fails): ${shareUrl}`
      )}`
    : "#"

  async function copyLink() {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      toast.add({
        type: "info",
        title: "Link copied to clipboard",
      })
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.add({
        type: "error",
        title: "Clipboard unavailable — copy the link above manually",
      })
    }
  }

  const operatorItems = storeOptions.map((o) => ({
    label: o.name,
    value: o.slug,
  }))
  const variationItems = variations.map((v) => ({
    label: formatVariationLabel(v, faceCurrency, lang),
    value: v.code,
  }))

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-2">
        <Badge variant="secondary" className="w-fit rounded-full">
          <UsersIcon data-icon="inline-start" />
          No Wallet Needed to Request
        </Badge>
        <h1 className="text-3xl font-bold tracking-tight">
          {dict.payRequestTitle}
        </h1>
        <p className="text-sm text-muted-foreground">
          {dict.payRequestSubtitle}
        </p>
      </div>

      {created ? (
        <Card className="fibup-enter ring-primary/20">
          <CardHeader>
            <CardTitle>Shareable Pay-for-Me Link Ready</CardTitle>
            <CardDescription>
              {created.requesterName} requested{" "}
              {formatMoney(
                created.amount,
                isCurrency(created.currency) ? created.currency : faceCurrency,
                lang
              )}{" "}
              of {createdBrand} {productDisplayName(created.product)} for{" "}
              <code className="font-mono">{created.recipient}</code>.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="rounded-2xl border bg-muted/50 p-3.5 font-mono text-xs break-all">
              {shareUrl}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={copyLink}
                className="fibup-press rounded-full px-5"
              >
                {copied ? (
                  <CheckIcon data-icon="inline-start" />
                ) : (
                  <CopyIcon data-icon="inline-start" />
                )}
                {copied ? "Copied Link" : "Copy Link"}
              </Button>
              <Button
                variant="secondary"
                render={
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
                nativeButton={false}
                className="fibup-press rounded-full px-5"
              >
                <MessageCircleIcon data-icon="inline-start" />
                Share on WhatsApp
              </Button>
              <Button
                variant="outline"
                render={<Link href={href(`/pay/${created.slug}`)} />}
                nativeButton={false}
                className="fibup-press rounded-full px-5"
              >
                <ExternalLinkIcon data-icon="inline-start" />
                Open Payer View
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setCreated(null)
                  setError(null)
                  setCopied(false)
                }}
                className="rounded-full px-4"
              >
                Create another link
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Request Details</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="flex flex-col gap-6">
              <FieldGroup className="gap-5">
                <Field>
                  <FieldLabel htmlFor="req-name">Your name</FieldLabel>
                  <Input
                    id="req-name"
                    required
                    placeholder="e.g. Chinedu in Lagos"
                    value={requesterName}
                    onChange={(e) => setRequesterName(e.target.value)}
                    className="h-11 rounded-xl"
                  />
                </Field>

                <Field>
                  <FieldLabel>Service</FieldLabel>
                  <ToggleGroup
                    value={[product]}
                    onValueChange={(vals) => {
                      const next = vals[0]
                      if (next && isProduct(next)) switchProduct(next)
                    }}
                    variant="outline"
                    className="flex w-full flex-wrap rounded-2xl p-1"
                  >
                    {PRODUCT_CATALOG.filter(
                      (p) => storeProductsForService(country, p.id).length > 0
                    ).map((p) => (
                      <ToggleGroupItem
                        key={p.id}
                        value={p.id}
                        className="flex-1 rounded-xl"
                      >
                        {p.label}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </Field>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel>Operator</FieldLabel>
                    <Select
                      items={operatorItems}
                      value={activeStore?.slug ?? ""}
                      onValueChange={(v) => {
                        if (v) {
                          const nextStore = storeOptions.find(
                            (item) => item.slug === v
                          )
                          applyStoreSelection(product, nextStore)
                        }
                      }}
                    >
                      <SelectTrigger className="h-11 w-full rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {operatorItems.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  {product !== "airtime" && variationItems.length > 0 && (
                    <Field>
                      <FieldLabel>Plan / Meter Type</FieldLabel>
                      <Select
                        items={variationItems}
                        value={variationCode}
                        onValueChange={(v) => {
                          if (v) {
                            setVariationCode(v)
                            const match = variations.find((x) => x.code === v)
                            if (match?.amount) {
                              setAmountInput(String(match.amount))
                            }
                          }
                        }}
                      >
                        <SelectTrigger className="h-11 w-full rounded-xl">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {variationItems.map((v) => (
                              <SelectItem key={v.value} value={v.value}>
                                {v.label}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="req-recipient">
                      {product === "esim" || product === "gift-card"
                        ? "Delivery email"
                        : "Phone / Meter / Smartcard"}
                    </FieldLabel>
                    <Input
                      id="req-recipient"
                      required
                      placeholder={
                        product === "electricity"
                          ? "Enter meter number"
                          : product === "tv"
                            ? "Enter smartcard / IUC"
                            : product === "esim" || product === "gift-card"
                              ? "buyer@example.com"
                              : phonePlaceholder(country)
                      }
                      value={recipient}
                      onChange={(e) => setRecipient(e.target.value)}
                      className="h-11 rounded-xl font-mono"
                    />
                  </Field>
                  <Field data-invalid={amountInput.length > 0 && !amountValid}>
                    <FieldLabel htmlFor="req-amount">
                      Amount ({faceCurrency})
                    </FieldLabel>
                    <Input
                      id="req-amount"
                      type="number"
                      step={1}
                      min={minAmount}
                      max={amountCap}
                      readOnly={isFixedPrice}
                      required
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      aria-invalid={amountInput.length > 0 && !amountValid}
                      className="h-11 rounded-xl font-mono tabular-nums read-only:bg-muted/50"
                    />
                    {amountInput.length > 0 && !amountValid ? (
                      <p className="text-xs text-destructive">
                        {faceCurrency === "NGN"
                          ? `Enter a whole naira amount between ${minAmount} and ${amountCap.toLocaleString("en-NG")}.`
                          : `Enter a whole ${faceCurrency} amount between ${minAmount} and ${amountCap.toLocaleString("en-US")}.`}
                      </p>
                    ) : null}
                  </Field>
                </div>

                <Field>
                  <FieldLabel htmlFor="req-note">
                    Optional note for your sender
                  </FieldLabel>
                  <Textarea
                    id="req-note"
                    rows={2}
                    placeholder="e.g. Monthly electricity token or mobile data"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="rounded-xl"
                  />
                  <FieldDescription>
                    Shown safely on the WhatsApp/OpenGraph link card.
                  </FieldDescription>
                </Field>
              </FieldGroup>

              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <Button
                type="submit"
                size="lg"
                disabled={busy || !amountValid}
                className="fibup-press h-11 rounded-full"
              >
                {busy && <Spinner data-icon="inline-start" />}
                {dict.createPayLink}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </main>
  )
}
