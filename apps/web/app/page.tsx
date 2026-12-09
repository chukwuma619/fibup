import { redirect } from "next/navigation"
import { freshPriceTick, latestPriceTick } from "@workspace/db/web"

import { Storefront } from "@/components/shop/storefront"
import {
  DEFAULT_NGN_PER_CKB,
  STORE_CATEGORIES,
  resolveSlugFromLegacyQuery,
  type StoreCategory,
} from "@/lib/store-catalog"

export const dynamic = "force-dynamic"

function parseCategory(raw?: string): StoreCategory {
  const valid = STORE_CATEGORIES.some((c) => c.id === raw)
  return valid ? (raw as StoreCategory) : "all"
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{
    category?: string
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

  let ngnPerCkb = DEFAULT_NGN_PER_CKB
  try {
    const [freshTick, latestTick] = await Promise.all([
      freshPriceTick(new Date()),
      latestPriceTick(),
    ])
    const displayTick = freshTick ?? latestTick
    if (displayTick && displayTick.coingeckoNgn > 0) {
      ngnPerCkb = displayTick.coingeckoNgn
    }
  } catch {
    // Database may not be running in frontend-only mode; keep default rate.
  }

  const initialCategory = parseCategory(query.category)

  return (
    <Storefront
      key={initialCategory}
      initialCategory={initialCategory}
      ngnPerCkb={ngnPerCkb}
    />
  )
}
