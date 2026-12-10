"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import {
  MoonIcon,
  ReceiptTextIcon,
  SearchIcon,
  SunIcon,
  UsersIcon,
} from "lucide-react"
import { useTheme } from "next-themes"

import { AccountDialog } from "@/components/auth/account-dialog"
import { FibupLogo } from "@/components/brand-logo"
import { LocalePreferences } from "@/components/locale-preferences"
import { useLocale } from "@/components/locale-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useClientOrders } from "@/lib/client-orders"
import type { ServerUser } from "@/lib/session"
import { cn } from "@/lib/utils"

const NAV_ITEMS = [
  { href: "/?category=phone-refill#catalog", category: "phone-refill", labelKey: "navRefills" },
  { href: "/?category=esim#catalog", category: "esim", labelKey: "navEsims" },
  { href: "/?category=gift-cards#catalog", category: "gift-cards", labelKey: "navGifts" },
  { href: "/?category=bills#catalog", category: "bills", labelKey: "navBills" },
] as const

function HeaderNavLinks() {
  const { href, restPath, dict } = useLocale()
  const searchParams = useSearchParams()
  const activeCategory = restPath === "/" ? searchParams.get("category") : null

  return (
    <nav className="flex items-center gap-1 overflow-x-auto sm:gap-2">
      {NAV_ITEMS.map((item) => {
        const isActive = restPath === "/" && activeCategory === item.category
        return (
          <Link
            key={item.category}
            href={href(item.href)}
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-sm transition-colors",
              isActive
                ? "border border-foreground/25 font-medium text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {dict[item.labelKey]}
          </Link>
        )
      })}
    </nav>
  )
}

export function SiteHeader({ user }: { user: ServerUser | null }) {
  const router = useRouter()
  const { href, restPath, dict } = useLocale()
  const { resolvedTheme, setTheme } = useTheme()
  const clientOrders = useClientOrders()
  const [headerQuery, setHeaderQuery] = useState("")

  const showHeaderSearch = restPath !== "/"
  const onOrders = restPath.startsWith("/orders")
  const onPay = restPath.startsWith("/pay")

  function handleHeaderSearch(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = headerQuery.trim()
    router.push(
      href(trimmed ? `/?q=${encodeURIComponent(trimmed)}#catalog` : "/#catalog")
    )
  }

  return (
    <header className="sticky top-0 z-40 bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-7xl flex-col px-4 sm:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          <div className="flex min-w-0 flex-1 items-center gap-6">
            <Link href={href("/")} aria-label="Fibup Home" className="fibup-press shrink-0">
              <FibupLogo size="sm" />
            </Link>

            {showHeaderSearch && (
              <form
                onSubmit={handleHeaderSearch}
                className="hidden w-full max-w-md items-center rounded-full border bg-muted/60 px-4 py-1.5 md:flex"
              >
                <input
                  value={headerQuery}
                  onChange={(e) => setHeaderQuery(e.target.value)}
                  placeholder={dict.searchPlaceholder}
                  aria-label={dict.searchStore}
                  className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label={dict.searchAction}
                  className="ml-2 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <SearchIcon className="size-4" />
                </button>
              </form>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <LocalePreferences />

            <Button
              variant={onOrders ? "secondary" : "ghost"}
              size="sm"
              render={<Link href={href("/orders")} />}
              nativeButton={false}
              className="fibup-press"
            >
              <ReceiptTextIcon data-icon="inline-start" />
              <span className="hidden sm:inline">{dict.orders}</span>
              {clientOrders.length > 0 && (
                <Badge
                  variant="secondary"
                  className="ml-0.5 px-1.5 text-[11px] tabular-nums"
                >
                  {clientOrders.length}
                </Badge>
              )}
            </Button>

            <AccountDialog user={user} />

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Toggle color theme"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              className="fibup-press"
            >
              <SunIcon className="hidden dark:block" />
              <MoonIcon className="dark:hidden" />
            </Button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 pb-3">
          <Suspense fallback={<div className="h-8" />}>
            <HeaderNavLinks />
          </Suspense>

          <Link
            href={href("/pay")}
            className={cn(
              "hidden shrink-0 items-center gap-1.5 text-xs transition-colors sm:inline-flex",
              onPay
                ? "font-medium text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <UsersIcon className="size-3.5" />
            {dict.family}
          </Link>
        </div>
      </div>
    </header>
  )
}
