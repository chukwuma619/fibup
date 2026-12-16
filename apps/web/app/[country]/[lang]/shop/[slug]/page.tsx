import type { Metadata } from "next"
import { notFound } from "next/navigation"
import {
  freshPriceTick,
  latestPriceTick,
  listSavedRecipients,
} from "@workspace/db/web"

import { ProductCheckout } from "@/components/shop/product-checkout"
import { isCountry } from "@/lib/markets"
import {
  serializeSavedRecipient,
  type SerializedSavedRecipient,
} from "@/lib/serialize"
import { getServerSession } from "@/lib/session"
import {
  DEFAULT_NGN_PER_CKB,
  STORE_PRODUCTS,
  getProductBySlug,
  productAvailableIn,
  productCurrency,
} from "@/lib/store-catalog"

export const dynamic = "force-dynamic"

const DEFAULT_USD_PER_CKB = DEFAULT_NGN_PER_CKB / 1580

export async function generateMetadata({
  params,
}: {
  params: Promise<{ country: string; lang: string; slug: string }>
}): Promise<Metadata> {
  const { slug, country } = await params
  const product = getProductBySlug(slug)
  if (
    !product ||
    (isCountry(country) && !productAvailableIn(product, country))
  ) {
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
  params: Promise<{ country: string; lang: string; slug: string }>
  searchParams: Promise<{
    recipient?: string
    mode?: string
    amount?: string
    variation?: string
  }>
}) {
  const [{ slug, country }, query, session] = await Promise.all([
    params,
    searchParams,
    getServerSession(),
  ])
  const product = getProductBySlug(slug)
  if (
    !product ||
    !isCountry(country) ||
    !productAvailableIn(product, country)
  ) {
    notFound()
  }

  let ngnPerCkb = DEFAULT_NGN_PER_CKB
  let usdPerCkb = DEFAULT_USD_PER_CKB
  let initialSavedRecipients: SerializedSavedRecipient[] = []

  try {
    const [freshTick, latestTick, recipients] = await Promise.all([
      freshPriceTick(new Date()),
      latestPriceTick(),
      session ? listSavedRecipients(session.user.id) : Promise.resolve([]),
    ])
    const displayTick = freshTick ?? latestTick
    if (displayTick && displayTick.coingeckoNgn > 0) {
      ngnPerCkb = displayTick.coingeckoNgn
    }
    if (displayTick && displayTick.coingeckoUsd > 0) {
      usdPerCkb = displayTick.coingeckoUsd
    }
    if (product.backendNetwork) {
      const nativeCurrency = productCurrency(product)
      initialSavedRecipients = recipients
        .filter(
          (item) =>
            item.network === product.backendNetwork &&
            item.currency === nativeCurrency
        )
        .map(serializeSavedRecipient)
    }
  } catch {
    // Database may not be running in frontend-only mode; keep defaults.
  }

  const siblingProducts = STORE_PRODUCTS.filter(
    (item) =>
      productAvailableIn(item, country) &&
      item.category === product.category &&
      item.slug !== product.slug
  ).slice(0, 4)

  return (
    <ProductCheckout
      product={product}
      siblingProducts={siblingProducts}
      ngnPerCkb={ngnPerCkb}
      usdPerCkb={usdPerCkb}
      prefill={query}
      initialSavedRecipients={initialSavedRecipients}
    />
  )
}
