import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { freshPriceTick, latestPriceTick } from "@workspace/db/web"

import { ProductCheckout } from "@/components/shop/product-checkout"
import { DEFAULT_NGN_PER_CKB, getProductBySlug } from "@/lib/store-catalog"

export const dynamic = "force-dynamic"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const product = getProductBySlug(slug)
  if (!product) {
    return { title: "Product Not Found" }
  }
  return {
    title: `${product.name} — Pay with CKB`,
    description: product.description,
  }
}

export default async function ShopProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{
    recipient?: string
    mode?: string
    amount?: string
    variation?: string
  }>
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams])
  const product = getProductBySlug(slug)
  if (!product) {
    notFound()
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

  return (
    <ProductCheckout
      product={product}
      ngnPerCkb={ngnPerCkb}
      prefill={query}
    />
  )
}
