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
import { useLocale } from "@/components/locale-provider"
import { Button } from "@/components/ui/button"
import { countryIn, countryLabel, fill } from "@/lib/i18n/labels"
import { countryFlag } from "@/lib/markets"
import {
  POPULAR_BY_COUNTRY,
  detectCarrier,
  formatLocalPhone,
  productsForCountry,
  type StoreCategory,
  type StoreProduct,
} from "@/lib/store-catalog"
import { cn } from "@/lib/utils"

type TabCategory = Exclude<StoreCategory, "all">

const CATALOG_TABS = [
  { id: "phone-refill", labelKey: "navRefills" },
  { id: "esim", labelKey: "navEsims" },
  { id: "gift-cards", labelKey: "navGifts" },
  { id: "bills", labelKey: "navBills" },
] as const

export function Storefront({
  initialCategory = "phone-refill",
  initialQuery = "",
}: {
  initialCategory?: TabCategory
  initialQuery?: string
}) {
  const router = useRouter()
  const { country, lang, dict, href } = useLocale()
  const [categoryState, setCategoryState] = useState<{
    prop: TabCategory
    value: TabCategory
  } | null>(null)
  const [searchState, setSearchState] = useState<{
    prop: string
    value: string
  } | null>(null)
  const catalog = useMemo(() => productsForCountry(country), [country])

  const category =
    categoryState !== null && categoryState.prop === initialCategory
      ? categoryState.value
      : initialCategory
  const search =
    searchState !== null && searchState.prop === initialQuery
      ? searchState.value
      : initialQuery

  function setCategory(next: TabCategory) {
    setCategoryState({ prop: initialCategory, value: next })
  }

  function setSearch(next: string) {
    setSearchState({ prop: initialQuery, value: next })
  }

  const trimmedSearch = search.trim()

  const detectedPhoneCarrier = useMemo(() => {
    const digitsOnly = trimmedSearch.replace(/[\s+\-()]/g, "")
    if (!/^\d{4,16}$/.test(digitsOnly)) return null
    return detectCarrier(country, trimmedSearch)
  }, [country, trimmedSearch])

  const popularHeroProducts = useMemo(
    () =>
      POPULAR_BY_COUNTRY[country]
        .map((slug) => catalog.find((item) => item.slug === slug))
        .filter((item): item is StoreProduct => Boolean(item)),
    [catalog, country]
  )

  const searchResults = useMemo(() => {
    if (!trimmedSearch) return []
    const q = trimmedSearch.toLowerCase()
    return catalog.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.shortName.toLowerCase().includes(q) ||
        item.country.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
    )
  }, [catalog, trimmedSearch])

  const categoryProducts = useMemo(
    () => catalog.filter((item) => item.category === category),
    [catalog, category]
  )

  function handleTabChange(next: TabCategory) {
    setCategory(next)
    router.replace(href(`/?category=${next}`), { scroll: false })
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (detectedPhoneCarrier) {
      const phone = trimmedSearch.replace(/\D/g, "")
      router.push(
        href(
          `/shop/${detectedPhoneCarrier.slug}?recipient=${encodeURIComponent(phone)}`
        )
      )
      return
    }
    const el = document.getElementById("catalog")
    el?.scrollIntoView({ behavior: "smooth" })
  }

  const countryName = countryLabel(dict, country)
  const countryPhrase = countryIn(dict, lang, country)

  return (
    <main className="relative overflow-x-clip">
      <div
        aria-hidden="true"
        className="fibup-hero-glow pointer-events-none absolute inset-x-0 top-0 h-112"
      />

      <div className="relative mx-auto flex w-full max-w-7xl flex-col px-4 sm:px-8">
        {/* Hero */}
        <section className="mx-auto flex w-full max-w-2xl flex-col items-center pt-10 pb-14 text-center sm:pt-16 sm:pb-20">
          <div className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-card/85 px-3.5 py-1 text-xs font-medium text-muted-foreground shadow-2xs">
            <span className="size-1.5 rounded-full bg-primary" />
            <span>{dict.powered}</span>
            <span className="text-border">·</span>
            <span aria-hidden="true">{countryFlag(country)}</span>
            <span className="text-foreground/85">{countryName}</span>
          </div>

          <h1 className="mt-6 text-4xl leading-[1.06] font-bold tracking-[-0.035em] text-balance sm:text-6xl">
            <span className="text-primary">{dict.heroLead} </span>
            {dict.heroTitle}
            <br />
            {dict.heroPaid}
          </h1>

          <p className="mt-4 max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
            {fill(dict.heroSubtitle, { country: countryPhrase })}
          </p>

          {/* Pill Search */}
          <form
            onSubmit={handleSearchSubmit}
            className="mt-8 flex h-13 w-full max-w-lg items-center gap-2 rounded-full border border-border bg-card pr-1.5 pl-4 shadow-sm transition-[border-color,box-shadow] focus-within:border-primary/50 focus-within:ring-4 focus-within:ring-primary/10"
          >
            <SearchIcon
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
            <input
              id="store-search"
              name="q"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={dict.searchPlaceholder}
              aria-label={dict.searchPlaceholder}
              className="min-w-0 flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none sm:text-sm"
            />
            {trimmedSearch.length > 0 && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label={dict.clearSearch}
                className="rounded-full p-1 text-muted-foreground transition-colors hover:text-foreground"
              >
                <XIcon className="size-4" />
              </button>
            )}
            <button
              type="submit"
              aria-label={dict.searchAction}
              className="fibup-press flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs"
            >
              <ArrowRightIcon className="size-4" />
            </button>
          </form>

          {/* Smart Carrier Prompt when typing a phone number */}
          {detectedPhoneCarrier && (
            <Link
              href={href(
                `/shop/${detectedPhoneCarrier.slug}?recipient=${encodeURIComponent(
                  trimmedSearch.replace(/\D/g, "")
                )}`
              )}
              className="fibup-enter mt-3 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-accent/60 px-4 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
            >
              <span>
                {fill(dict.topUp, {
                  phone: formatLocalPhone(country, trimmedSearch),
                  brand: detectedPhoneCarrier.shortName,
                })}
              </span>
              <ArrowRightIcon className="size-3.5 text-primary" />
            </Link>
          )}

          <p className="mt-3 text-xs text-muted-foreground">
            {dict.heroDisclaimer}
          </p>

          {/* Popular Quick-Pick Strip */}
          <div className="mt-7 w-full max-w-lg rounded-2xl border border-border/70 bg-card/75 p-3.5 text-left shadow-2xs">
            <div className="mb-2.5 flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true">{countryFlag(country)}</span>
                <span>{fill(dict.popularIn, { country: countryPhrase })}</span>
              </span>
              <a
                href="#catalog"
                className="text-foreground/75 transition-colors hover:text-primary"
              >
                {dict.browse} →
              </a>
            </div>
            <div className="grid grid-cols-4 gap-2.5">
              {popularHeroProducts.map((item) => (
                <Link
                  key={item.slug}
                  href={href(`/shop/${item.slug}`)}
                  aria-label={item.name}
                  className="fibup-card-hover aspect-5/3 overflow-hidden rounded-xl ring-1 ring-foreground/8"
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
        </section>

        {/* Catalog Section */}
        <section id="catalog" className="scroll-mt-24 py-8 sm:py-12">
          {trimmedSearch.length > 0 && !detectedPhoneCarrier ? (
            <div className="flex flex-col gap-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                  {fill(dict.resultsFor, { query: trimmedSearch })}
                </h2>
                <div className="flex items-center gap-3">
                  <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                    {searchResults.length === 1
                      ? dict.productCountOne
                      : fill(dict.productCount, {
                          count: searchResults.length,
                        })}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSearch("")}
                    className="rounded-full"
                  >
                    {dict.clear}
                  </Button>
                </div>
              </div>

              {searchResults.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed bg-card/50 py-16 text-center">
                  <p className="text-sm font-medium text-foreground">
                    {dict.emptyTitle}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {dict.emptyHint}
                  </p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setSearch("")}
                    className="mt-1 rounded-full"
                  >
                    {dict.clearSearch}
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
                  {searchResults.map((product) => (
                    <BrandCard key={product.slug} product={product} />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-8">
              <div className="flex flex-col items-center justify-between gap-4 md:flex-row">
                <div className="flex items-baseline gap-3">
                  <h2 className="text-2xl font-bold tracking-tight">
                    {dict.catalogHeading}
                  </h2>
                  <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                    {categoryProducts.length === 1
                      ? dict.productCountOne
                      : fill(dict.productCount, {
                          count: categoryProducts.length,
                        })}
                  </span>
                </div>

                <div
                  role="tablist"
                  aria-label={dict.catalogHeading}
                  className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full bg-muted/80 p-1"
                >
                  {CATALOG_TABS.map((tab) => {
                    const active = category === tab.id
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => handleTabChange(tab.id)}
                        className={cn(
                          "fibup-press shrink-0 rounded-full px-4 py-1.5 text-xs font-medium transition-colors sm:text-sm",
                          active
                            ? "bg-background text-foreground shadow-xs ring-1 ring-foreground/6"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {dict[tab.labelKey]}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
                {categoryProducts.map((product) => (
                  <BrandCard key={product.slug} product={product} />
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Trust Strip */}
        <section className="mt-10 grid gap-5 border-t border-border/70 pt-14 sm:grid-cols-3">
          <div className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card/70 p-6">
            <div className="flex size-9 items-center justify-center rounded-xl bg-accent text-primary">
              <UserCheckIcon className="size-4" />
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-semibold">{dict.trustNoAccount}</h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {dict.trustNoAccountBody}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card/70 p-6">
            <div className="flex size-9 items-center justify-center rounded-xl bg-accent text-primary">
              <ZapIcon className="size-4" />
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-semibold">{dict.trustInstant}</h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {dict.trustInstantBody}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card/70 p-6">
            <div className="flex size-9 items-center justify-center rounded-xl bg-accent text-primary">
              <ShieldCheckIcon className="size-4" />
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-semibold">{dict.trustFiber}</h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {dict.trustFiberBody}
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}
