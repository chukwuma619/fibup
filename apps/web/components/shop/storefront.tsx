"use client"

import { useMemo, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowRightIcon,
  SearchIcon,
  ShieldCheckIcon,
  UserCheckIcon,
  XIcon,
  ZapIcon,
} from "lucide-react"

import { BrandCard } from "@/components/shop/brand-card"
import { Button } from "@/components/ui/button"
import {
  POPULAR_HERO_SLUGS,
  STORE_PRODUCTS,
  detectNigerianCarrier,
  formatNigerianPhone,
  normalizeNigerianPhoneDigits,
  type StoreCategory,
  type StoreProduct,
} from "@/lib/store-catalog"
import { cn } from "@/lib/utils"

type TabCategory = Exclude<StoreCategory, "all">

const CATALOG_TABS: readonly { id: TabCategory; label: string }[] = [
  { id: "phone-refill", label: "Phone Refills" },
  { id: "esim", label: "eSIMs" },
  { id: "gift-cards", label: "Gift Cards" },
  { id: "bills", label: "Bills" },
]

export function Storefront({
  initialCategory = "phone-refill",
  initialQuery = "",
}: {
  initialCategory?: TabCategory
  initialQuery?: string
}) {
  const router = useRouter()
  const [category, setCategory] = useState<TabCategory>(initialCategory)
  const [search, setSearch] = useState(initialQuery)

  const trimmedSearch = search.trim()

  const detectedPhoneCarrier = useMemo(() => {
    const digitsOnly = trimmedSearch.replace(/[\s+\-()]/g, "")
    if (!/^\d{4,14}$/.test(digitsOnly)) return null
    return detectNigerianCarrier(trimmedSearch)
  }, [trimmedSearch])

  const normalizedPhone = useMemo(
    () => normalizeNigerianPhoneDigits(trimmedSearch),
    [trimmedSearch]
  )

  const popularHeroProducts = useMemo(
    () =>
      POPULAR_HERO_SLUGS.map((slug) =>
        STORE_PRODUCTS.find((item) => item.slug === slug)
      ).filter((item): item is StoreProduct => Boolean(item)),
    []
  )

  const searchResults = useMemo(() => {
    if (!trimmedSearch) return []
    const q = trimmedSearch.toLowerCase()
    return STORE_PRODUCTS.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.shortName.toLowerCase().includes(q) ||
        item.country.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
    )
  }, [trimmedSearch])

  const categoryProducts = useMemo(
    () => STORE_PRODUCTS.filter((item) => item.category === category),
    [category]
  )

  function handleTabChange(next: TabCategory) {
    setCategory(next)
    router.replace(`/?category=${next}`, { scroll: false })
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (detectedPhoneCarrier && normalizedPhone.length >= 10) {
      router.push(
        `/shop/${detectedPhoneCarrier.slug}?recipient=${encodeURIComponent(normalizedPhone)}`
      )
      return
    }
    const el = document.getElementById("catalog")
    el?.scrollIntoView({ behavior: "smooth" })
  }

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col px-4 sm:px-8">
      {/* Spacious Centered Hero */}
      <section className="mx-auto flex w-full max-w-3xl flex-col items-center pt-12 pb-20 text-center sm:pt-20 sm:pb-28">
        <h1 className="text-4xl leading-[1.06] font-extrabold tracking-tight uppercase sm:text-6xl">
          <span className="text-primary">Instant</span> Refills &amp; eSIMs
          <br />
          Paid with Fiber
        </h1>

        <p className="mt-4 max-w-xl text-sm text-muted-foreground sm:text-base">
          Airtime, travel eSIMs, gift cards &amp; bills across Nigeria and
          worldwide.
        </p>
        <p className="mt-3 max-w-xl text-xs text-muted-foreground sm:text-sm">
          Delivery is mocked for now. Fiber payments are real testnet CKB.
          Later, Fibup can partner with providers to fulfill these services.
        </p>

        {/* Centered Pill Search */}
        <form
          onSubmit={handleSearchSubmit}
          className="mt-9 flex h-12 w-full max-w-[460px] items-center gap-2 rounded-full border border-border bg-muted/65 pr-1.5 pl-5 transition-colors focus-within:border-foreground/30"
        >
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search MTN, eSIM, Apple, DStv or phone number…"
            aria-label="Search brands or enter phone number"
            className="min-w-0 flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          {trimmedSearch.length > 0 && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="rounded-full p-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              <XIcon className="size-4" />
            </button>
          )}
          <button
            type="submit"
            aria-label="Search"
            className="fibup-press flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
          >
            <SearchIcon className="size-4" />
          </button>
        </form>

        {/* Smart Nigerian Carrier Prompt when typing a phone number */}
        {detectedPhoneCarrier && (
          <Link
            href={`/shop/${detectedPhoneCarrier.slug}?recipient=${encodeURIComponent(
              normalizedPhone
            )}`}
            className="fibup-enter mt-3 inline-flex items-center gap-2 rounded-full border bg-card px-4 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40"
          >
            <span>
              Top up{" "}
              <span className="font-mono">
                {formatNigerianPhone(normalizedPhone)}
              </span>{" "}
              on {detectedPhoneCarrier.name}
            </span>
            <ArrowRightIcon className="size-3.5 text-primary" />
          </Link>
        )}

        {/* Compact Popular in Nigeria Tray */}
        <div className="mt-4 w-full max-w-[460px] rounded-2xl border border-border/80 bg-card/70 p-3.5 text-left">
          <div className="mb-2.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <span aria-hidden="true">🇳🇬</span>
            <span>Popular in Nigeria</span>
          </div>
          <div className="grid grid-cols-4 gap-2.5">
            {popularHeroProducts.map((item) => (
              <Link
                key={item.slug}
                href={`/shop/${item.slug}`}
                aria-label={item.name}
                className="fibup-card-hover aspect-[5/3] overflow-hidden rounded-lg ring-1 ring-foreground/8"
              >
                <Image
                  src={item.image}
                  alt={item.name}
                  width={400}
                  height={240}
                  unoptimized
                  className="size-full object-cover"
                />
              </Link>
            ))}
          </div>
        </div>

        <a
          href="#catalog"
          className="fibup-press mt-9 inline-flex h-11 items-center justify-center rounded-full bg-foreground px-7 text-sm font-medium text-background transition-opacity hover:opacity-90"
        >
          Browse products
        </a>
      </section>

      {/* Catalog Section */}
      <section id="catalog" className="scroll-mt-28 py-10 sm:py-16">
        {trimmedSearch.length > 0 && !detectedPhoneCarrier ? (
          <div className="flex flex-col gap-8">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                Results for &ldquo;{trimmedSearch}&rdquo;
              </h2>
              <div className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground tabular-nums">
                  {searchResults.length}{" "}
                  {searchResults.length === 1 ? "product" : "products"}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSearch("")}
                >
                  Clear
                </Button>
              </div>
            </div>

            {searchResults.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border py-16 text-center">
                <p className="text-sm font-medium text-foreground">
                  No matching products
                </p>
                <p className="text-xs text-muted-foreground">
                  Try searching for MTN, eSIM, Apple, Steam, DStv, or Ikeja
                  Electric.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
                {searchResults.map((product) => (
                  <BrandCard key={product.slug} product={product} />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col">
            <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
              Everything you need, paid in CKB
            </h2>

            {/* Centered Segmented Pill Switcher */}
            <div className="mt-7 flex justify-center">
              <div className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full bg-muted/70 p-1.5">
                {CATALOG_TABS.map((tab) => {
                  const active = category === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleTabChange(tab.id)}
                      className={cn(
                        "fibup-press shrink-0 rounded-full px-5 py-2 text-sm font-medium transition-colors",
                        active
                          ? "bg-foreground text-background shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {tab.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 4-Column Spacious Product Grid */}
            <div className="mt-10 grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
              {categoryProducts.map((product) => (
                <BrandCard key={product.slug} product={product} />
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Quiet 3-Column Trust Strip */}
      <section className="mt-10 grid gap-8 border-t py-16 sm:grid-cols-3">
        <div className="flex flex-col gap-2">
          <UserCheckIcon className="size-5 text-primary" />
          <h3 className="text-sm font-semibold">No Account Required</h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Pick a brand, enter a phone number or email, and pay directly with
            your Fiber wallet.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <ZapIcon className="size-5 text-primary" />
          <h3 className="text-sm font-semibold">Instant Delivery</h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Airtime, eSIM QR codes, gift vouchers, and electricity tokens arrive
            within seconds.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <ShieldCheckIcon className="size-5 text-primary" />
          <h3 className="text-sm font-semibold">Protected by Fiber</h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Hold invoices ensure your CKB only settles once delivery is
            confirmed.
          </p>
        </div>
      </section>
    </main>
  )
}
