import Image from "next/image"
import Link from "next/link"
import { ZapIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import type { StoreProduct } from "@/lib/store-catalog"

export function BrandCard({ product }: { product: StoreProduct }) {
  return (
    <Link
      href={`/shop/${product.slug}`}
      className="group fibup-card-hover flex flex-col gap-2.5 rounded-2xl focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-muted shadow-xs ring-1 ring-foreground/8 transition-shadow group-hover:shadow-md">
        <Image
          src={product.image}
          alt={product.name}
          width={400}
          height={250}
          unoptimized
          className="size-full object-cover"
        />
        {product.badge && (
          <Badge
            variant="secondary"
            className="absolute top-2.5 right-2.5 bg-background/90 text-[11px] font-medium text-foreground shadow-xs backdrop-blur-xs"
          >
            {product.badge}
          </Badge>
        )}
      </div>

      <div className="flex flex-col gap-0.5 px-0.5">
        <span className="truncate text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
          {product.name}
        </span>
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate">{product.country}</span>
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-primary">
            <ZapIcon className="size-3" />
            Instant
          </span>
        </div>
      </div>
    </Link>
  )
}
