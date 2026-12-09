"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useClientOrders } from "@/lib/client-orders"
import type { ServerUser } from "@/lib/session"
import { cn } from "@/lib/utils"

const NAV_ITEMS = [
  { href: "/?category=phone-refill#catalog", category: "phone-refill", label: "Phone Refills" },
  { href: "/?category=esim#catalog", category: "esim", label: "eSIMs" },
  { href: "/?category=gift-cards#catalog", category: "gift-cards", label: "Gift Cards" },
  { href: "/?category=bills#catalog", category: "bills", label: "Bills" },
] as const

function HeaderNavLinks() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const activeCategory = pathname === "/" ? searchParams.get("category") : null

  return (
    <nav className="flex items-center gap-1 overflow-x-auto sm:gap-2">
      {NAV_ITEMS.map((item) => {
        const isActive = pathname === "/" && activeCategory === item.category
        return (
          <Link
            key={item.category}
            href={item.href}
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-sm transition-colors",
              isActive
                ? "border border-foreground/25 font-medium text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {item.label}
          </Link>
        )
      })}
    </nav>
  )
}

export function SiteHeader({ user }: { user: ServerUser | null }) {
  const pathname = usePathname()
  const router = useRouter()
  const { resolvedTheme, setTheme } = useTheme()
  const clientOrders = useClientOrders()
  const [headerQuery, setHeaderQuery] = useState("")

  const showHeaderSearch = pathname !== "/"

  function handleHeaderSearch(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = headerQuery.trim()
    router.push(
      trimmed ? `/?q=${encodeURIComponent(trimmed)}#catalog` : "/#catalog"
    )
  }

  return (
    <header className="sticky top-0 z-40 bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-7xl flex-col px-4 sm:px-8">
        {/* Top Row */}
        <div className="flex h-16 items-center justify-between gap-4">
          <div className="flex min-w-0 flex-1 items-center gap-6">
            <Link href="/" aria-label="Fibup Home" className="fibup-press shrink-0">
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
                  placeholder="Search brands, eSIMs, refills…"
                  aria-label="Search store"
                  className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Search"
                  className="ml-2 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <SearchIcon className="size-4" />
                </button>
              </form>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <span className="hidden items-center gap-1.5 px-2.5 text-xs font-medium text-muted-foreground sm:inline-flex">
              <span aria-hidden="true">🇳🇬</span>
              NG / NGN
            </span>

            <Button
              variant={pathname.startsWith("/orders") ? "secondary" : "ghost"}
              size="sm"
              render={<Link href="/orders" />}
              nativeButton={false}
              className="fibup-press"
            >
              <ReceiptTextIcon data-icon="inline-start" />
              <span className="hidden sm:inline">Orders</span>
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

        {/* Second Row: Calm Category Links */}
        <div className="flex items-center justify-between gap-4 pb-3">
          <Suspense fallback={<div className="h-8" />}>
            <HeaderNavLinks />
          </Suspense>

          <Link
            href="/pay"
            className={cn(
              "hidden shrink-0 items-center gap-1.5 text-xs transition-colors sm:inline-flex",
              pathname.startsWith("/pay")
                ? "font-medium text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <UsersIcon className="size-3.5" />
            Send to Family
          </Link>
        </div>
      </div>
    </header>
  )
}
