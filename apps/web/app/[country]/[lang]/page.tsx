import { redirect } from "next/navigation"

import { Storefront } from "@/components/shop/storefront"
import { isCountry, isLanguage, localePath } from "@/lib/markets"
import {
  resolveMarketRouteForOrder,
  type StoreCategory,
} from "@/lib/store-catalog"

export const dynamic = "force-dynamic"

type TabCategory = Exclude<StoreCategory, "all">

const VALID_TABS = new Set<TabCategory>([
  "phone-refill",
  "esim",
  "gift-cards",
  "bills",
])

function parseTabCategory(raw?: string): TabCategory {
  if (raw && VALID_TABS.has(raw as TabCategory)) {
    return raw as TabCategory
  }
  return "phone-refill"
}

export default async function HomePage({
  params,
  searchParams,
}: {
  params: Promise<{ country: string; lang: string }>
  searchParams: Promise<{
    category?: string
    q?: string
    product?: string
    network?: string
    recipient?: string
    variation?: string
    amount?: string
    currency?: string
  }>
}) {
  const [route, query] = await Promise.all([params, searchParams])
  const country = isCountry(route.country) ? route.country : "ng"
  const lang = isLanguage(route.lang) ? route.lang : "en"

  const legacyRoute = resolveMarketRouteForOrder(
    {
      product: query.product,
      network: query.network,
      currency: query.currency,
    },
    country
  )
  if (legacyRoute) {
    const params = new URLSearchParams()
    if (query.recipient) params.set("recipient", query.recipient)
    if (query.amount) params.set("amount", query.amount)
    if (query.variation) params.set("variation", query.variation)
    if (query.currency) params.set("currency", query.currency)
    if (query.product === "data") params.set("mode", "data")
    const qs = params.toString()
    redirect(
      localePath(
        legacyRoute.country,
        lang,
        qs ? `/shop/${legacyRoute.slug}?${qs}` : `/shop/${legacyRoute.slug}`
      )
    )
  }

  const initialCategory = parseTabCategory(query.category)
  const initialQuery = query.q?.trim() ?? ""

  return (
    <Storefront initialCategory={initialCategory} initialQuery={initialQuery} />
  )
}
