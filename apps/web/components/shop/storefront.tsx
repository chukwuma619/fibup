"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowRightIcon,
  GlobeIcon,
  SearchIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
  XIcon,
  ZapIcon,
} from "lucide-react"

import { BrandCard } from "@/components/shop/brand-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Separator } from "@/components/ui/separator"
import {
  DEFAULT_NGN_PER_CKB,
  FEATURED_SLUGS,
  STORE_CATEGORIES,
  STORE_PRODUCTS,
  detectNigerianCarrier,
  normalizeNigerianPhoneDigits,
  type StoreCategory,
  type StoreProduct,
} from "@/lib/store-catalog"
import { cn } from "@/lib/utils"

const CARRIER_PRODUCTS = STORE_PRODUCTS.filter(
  (p) => p.category === "phone-refill"
)

export function Storefront({
  initialCategory = "all",
  ngnPerCkb = DEFAULT_NGN_PER_CKB,
}: {
  initialCategory?: StoreCategory
  ngnPerCkb?: number
}) {
  const router = useRouter()
  const [category, setCategory] = useState<StoreCategory>(initialCategory)
  const [search, setSearch] = useState("")
  const [quickPhone, setQuickPhone] = useState("")
  const [manualCarrierSlug, setManualCarrierSlug] = useState<string | null>(null)

  const detectedCarrier = useMemo(
    () => detectNigerianCarrier(quickPhone),
    [quickPhone]
  )
  const activeCarrier = useMemo(() => {
    if (manualCarrierSlug) {
      const match = CARRIER_PRODUCTS.find((p) => p.slug === manualCarrierSlug)
      if (match) return match
    }
    return detectedCarrier ?? CARRIER_PRODUCTS[0]!
  }, [manualCarrierSlug, detectedCarrier])

  const normalizedPhone = useMemo(
    () => normalizeNigerianPhoneDigits(quickPhone),
    [quickPhone]
  )
  const quickPhoneReady = normalizedPhone.length >= 10

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase()
    return STORE_PRODUCTS.filter((item) => {
      if (category !== "all" && item.category !== category) return false
      if (!query) return true
      return (
        item.name.toLowerCase().includes(query) ||
        item.shortName.toLowerCase().includes(query) ||
        item.country.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query)
      )
    })
  }, [category, search])

  function selectCategory(next: StoreCategory) {
    setCategory(next)
    router.push(next === "all" ? "/" : `/?category=${next}`, { scroll: false })
  }

  function handleQuickRefill(e: React.FormEvent) {
    e.preventDefault()
    const targetSlug = activeCarrier.slug
    const params = new URLSearchParams()
    if (normalizedPhone.length > 0) {
      params.set("recipient", normalizedPhone)
    }
    const qs = params.toString()
    router.push(qs ? `/shop/${targetSlug}?${qs}` : `/shop/${targetSlug}`)
  }

  const featuredProducts = useMemo(
    () =>
      FEATURED_SLUGS.map((slug) =>
        STORE_PRODUCTS.find((item) => item.slug === slug)
      ).filter((item): item is StoreProduct => Boolean(item)),
    []
  )

  const phoneProducts = useMemo(
    () => STORE_PRODUCTS.filter((p) => p.category === "phone-refill"),
    []
  )
  const esimProducts = useMemo(
    () => STORE_PRODUCTS.filter((p) => p.category === "esim"),
    []
  )
  const giftCardProducts = useMemo(
    () => STORE_PRODUCTS.filter((p) => p.category === "gift-cards"),
    []
  )
  const billProducts = useMemo(
    () => STORE_PRODUCTS.filter((p) => p.category === "bills"),
    []
  )

  const showSections = category === "all" && search.trim().length === 0

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-8 sm:px-6 sm:py-10">
      {/* Storefront Hero */}
      <section className="flex flex-col items-center gap-6 text-center">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Badge variant="secondary" className="gap-1.5 px-3 py-1 text-xs">
            <span aria-hidden="true">🇳🇬</span>
            Nigeria &amp; Global Catalog
          </Badge>
          <span className="text-xs text-muted-foreground tabular-nums">
            1 CKB ≈ ₦{ngnPerCkb.toFixed(2)}
          </span>
        </div>

        <div className="flex max-w-2xl flex-col gap-2.5">
          <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
            Live on CKB
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            Buy airtime, travel eSIMs, gift cards, and pay everyday bills in
            Nigeria &amp; worldwide — delivered instantly over Nervos Fiber.
          </p>
        </div>

        {/* Search Bar */}
        <div className="w-full max-w-xl">
          <InputGroup className="h-11 rounded-2xl bg-card shadow-xs">
            <InputGroupAddon align="inline-start" className="pl-3.5">
              <SearchIcon className="size-4 text-muted-foreground" />
            </InputGroupAddon>
            <InputGroupInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search MTN, eSIM, Apple, Steam, DStv, Ikeja Electric…"
              aria-label="Search products and brands"
              className="text-sm"
            />
            {search.length > 0 && (
              <InputGroupAddon align="inline-end" className="pr-2">
                <InputGroupButton
                  type="button"
                  size="icon-xs"
                  aria-label="Clear search"
                  onClick={() => setSearch("")}
                >
                  <XIcon />
                </InputGroupButton>
              </InputGroupAddon>
            )}
          </InputGroup>
        </div>

        {/* Quick Nigerian Phone Refill Strip */}
        <form
          onSubmit={handleQuickRefill}
          className="flex w-full max-w-3xl flex-col gap-3 rounded-3xl border bg-card p-3 shadow-xs sm:flex-row sm:items-center sm:p-2.5 sm:pl-4"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground sm:shrink-0">
            <SmartphoneIcon className="size-4 text-primary" />
            <span>Quick Phone Refill</span>
          </div>

          <div className="flex flex-1 items-center gap-2">
            <InputGroup className="h-9 flex-1 rounded-xl bg-muted/40">
              <InputGroupAddon align="inline-start" className="pl-3 font-mono text-xs text-muted-foreground">
                +234
              </InputGroupAddon>
              <InputGroupInput
                type="tel"
                inputMode="tel"
                value={quickPhone}
                onChange={(e) => {
                  setQuickPhone(e.target.value)
                  if (manualCarrierSlug !== null) {
                    setManualCarrierSlug(null)
                  }
                }}
                placeholder="0803 123 4567"
                aria-label="Nigerian phone number for quick refill"
                className="font-mono text-sm"
              />
            </InputGroup>

            <div className="hidden items-center gap-1 lg:flex">
              {CARRIER_PRODUCTS.map((carrier) => {
                const selected = activeCarrier.slug === carrier.slug
                return (
                  <button
                    key={carrier.slug}
                    type="button"
                    onClick={() => setManualCarrierSlug(carrier.slug)}
                    className={cn(
                      "fibup-press rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                      selected
                        ? "bg-accent text-accent-foreground ring-1 ring-primary/30"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    {carrier.shortName}
                  </button>
                )
              })}
            </div>
          </div>

          <Button
            type="submit"
            size="sm"
            className="fibup-press h-9 shrink-0 rounded-xl px-4"
          >
            {quickPhoneReady
              ? `Top up ${activeCarrier.shortName}`
              : `Refill ${activeCarrier.shortName}`}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </form>
      </section>

      {/* Category Filter Pills */}
      <div className="flex items-center justify-between gap-4 overflow-x-auto pb-1">
        <div className="flex items-center gap-2">
          {STORE_CATEGORIES.map((item) => {
            const active = category === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectCategory(item.id)}
                className={cn(
                  "fibup-press shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-foreground text-background"
                    : "bg-card text-muted-foreground ring-1 ring-border hover:bg-muted hover:text-foreground"
                )}
              >
                {item.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Catalog Grid or Curated Sections */}
      {showSections ? (
        <div className="flex flex-col gap-12">
          <CatalogSection
            title="Popular in Nigeria"
            subtitle="Most purchased refills, eSIMs, and digital gift cards"
            products={featuredProducts}
          />
          <CatalogSection
            title="Phone Refill"
            subtitle="Instant airtime and data bundles for Nigerian carriers"
            products={phoneProducts}
            onViewAll={() => selectCategory("phone-refill")}
          />
          <CatalogSection
            title="eSIMs"
            subtitle="Prepaid travel and local 5G data delivered via QR code"
            products={esimProducts}
            onViewAll={() => selectCategory("esim")}
          />
          <CatalogSection
            title="Gift Cards"
            subtitle="Global entertainment, gaming, and local shopping vouchers"
            products={giftCardProducts}
            onViewAll={() => selectCategory("gift-cards")}
          />
          <CatalogSection
            title="Bills & Utilities"
            subtitle="Prepaid electricity tokens and Cable TV subscriptions"
            products={billProducts}
            onViewAll={() => selectCategory("bills")}
          />
        </div>
      ) : (
        <section className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xl font-semibold tracking-tight">
              {search.trim().length > 0
                ? `Search results for "${search.trim()}"`
                : STORE_CATEGORIES.find((c) => c.id === category)?.label}
            </h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {filteredProducts.length}{" "}
              {filteredProducts.length === 1 ? "product" : "products"}
            </span>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-3xl border bg-card py-16 text-center">
              <p className="text-sm font-medium text-foreground">
                No products matched your search
              </p>
              <p className="text-xs text-muted-foreground">
                Try searching for MTN, eSIM, Apple, Steam, DStv, or Ikeja
                Electric.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch("")
                  selectCategory("all")
                }}
                className="fibup-press mt-1"
              >
                Reset filters
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
              {filteredProducts.map((product) => (
                <BrandCard key={product.slug} product={product} />
              ))}
            </div>
          )}
        </section>
      )}

      <Separator />

      {/* Clean Trust Strip */}
      <section className="grid gap-6 pb-4 sm:grid-cols-3">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
            <ZapIcon className="size-4" />
          </span>
          <div className="flex flex-col gap-0.5">
            <h3 className="text-sm font-semibold">Instant delivery</h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Airtime, eSIM QR codes, gift vouchers, and electricity tokens are
              issued the moment your Fiber payment settles.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
            <ShieldCheckIcon className="size-4" />
          </span>
          <div className="flex flex-col gap-0.5">
            <h3 className="text-sm font-semibold">
              Pay-on-delivery protection
            </h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Fiber hold invoices lock your CKB safely until delivery is
              confirmed — automatic failback if anything goes wrong.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
            <GlobeIcon className="size-4" />
          </span>
          <div className="flex flex-col gap-0.5">
            <h3 className="text-sm font-semibold">Private checkout</h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              No sign-up or KYC required to top up for yourself, friends, or
              family anywhere in Nigeria and beyond.
            </p>
          </div>
        </div>
      </section>
    </main>
  )
}

function CatalogSection({
  title,
  subtitle,
  products,
  onViewAll,
}: {
  title: string
  subtitle: string
  products: readonly StoreProduct[]
  onViewAll?: () => void
}) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
        {onViewAll && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onViewAll}
            className="fibup-press shrink-0 text-xs text-muted-foreground hover:text-foreground"
          >
            View all
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
        {products.map((product) => (
          <BrandCard key={product.slug} product={product} />
        ))}
      </div>
    </section>
  )
}
