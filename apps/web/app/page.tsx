import { redirect } from "next/navigation"

import { Storefront } from "@/components/shop/storefront"
import {
  resolveSlugFromLegacyQuery,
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
  searchParams,
}: {
  searchParams: Promise<{
    category?: string
    q?: string
    product?: string
    network?: string
    recipient?: string
    variation?: string
    amount?: string
  }>
}) {
  const query = await searchParams

  const legacySlug = resolveSlugFromLegacyQuery(query.product, query.network)
  if (legacySlug) {
    const params = new URLSearchParams()
    if (query.recipient) params.set("recipient", query.recipient)
    if (query.amount) params.set("amount", query.amount)
    if (query.variation) params.set("variation", query.variation)
    if (query.product === "data") params.set("mode", "data")
    const qs = params.toString()
    redirect(qs ? `/shop/${legacySlug}?${qs}` : `/shop/${legacySlug}`)
  }

  const initialCategory = parseTabCategory(query.category)
  const initialQuery = query.q?.trim() ?? ""

  return (
    <Storefront
      key={`${initialCategory}:${initialQuery}`}
      initialCategory={initialCategory}
      initialQuery={initialQuery}
    />
  )
}
