"use client"

import Image from "next/image"
import Link from "next/link"
import { ArrowUpRightIcon } from "lucide-react"

import { useLocale } from "@/components/locale-provider"
import { priceRangeLabel, type StoreProduct } from "@/lib/store-catalog"

export function BrandCard({ product }: { product: StoreProduct }) {
  const { href, lang, currency } = useLocale()

  return (
    <Link
      href={href(`/shop/${product.slug}`)}
      className="group fibup-card-hover flex flex-col rounded-2xl border border-border/70 bg-card p-2.5 shadow-2xs hover:border-foreground/20 hover:shadow-sm focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    >
      <div className="aspect-5/3 w-full overflow-hidden rounded-xl bg-muted ring-1 ring-foreground/6">
        <Image
          src={product.image}
          alt={product.name}
          width={400}
          height={240}
          unoptimized
          className="size-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </div>

      <div className="flex items-center justify-between gap-2 px-1 pt-2.5 pb-1">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-sm font-semibold tracking-tight text-foreground transition-colors group-hover:text-primary">
            {product.name}
          </span>
          <span className="truncate text-xs text-muted-foreground tabular-nums">
            {priceRangeLabel(product, lang, currency)}
          </span>
        </div>

        <ArrowUpRightIcon
          aria-hidden="true"
          className="size-3.5 shrink-0 text-muted-foreground/60 opacity-0 transition-opacity duration-200 group-hover:text-primary group-hover:opacity-100"
        />
      </div>
    </Link>
  )
}
