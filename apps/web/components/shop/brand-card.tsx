"use client"

import Image from "next/image"
import Link from "next/link"

import { useLocale } from "@/components/locale-provider"
import { priceRangeLabel, type StoreProduct } from "@/lib/store-catalog"

export function BrandCard({ product }: { product: StoreProduct }) {
  const { href, lang, currency } = useLocale()

  return (
    <Link
      href={href(`/shop/${product.slug}`)}
      className="group fibup-card-hover flex flex-col focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    >
      <div className="aspect-[5/3] w-full overflow-hidden rounded-xl bg-muted ring-1 ring-foreground/6">
        <Image
          src={product.image}
          alt={product.name}
          width={400}
          height={240}
          unoptimized
          className="size-full object-cover"
        />
      </div>

      <div className="flex flex-col gap-0.5 pt-2.5">
        <span className="truncate text-[15px] font-semibold text-foreground transition-colors group-hover:text-primary">
          {product.name}
        </span>
        <span className="truncate text-xs text-muted-foreground tabular-nums">
          {priceRangeLabel(product, lang, currency)}
        </span>
      </div>
    </Link>
  )
}
