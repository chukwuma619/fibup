"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  BotIcon,
  MoonIcon,
  ReceiptTextIcon,
  SearchIcon,
  StoreIcon,
  SunIcon,
  UsersIcon,
} from "lucide-react"
import { useTheme } from "next-themes"

import { AccountDialog } from "@/components/auth/account-dialog"
import { FibupLogo } from "@/components/brand-logo"
import { useDeveloperMode } from "@/components/developer-mode-provider"
import { LocalePreferences } from "@/components/locale-preferences"
import { useLocale } from "@/components/locale-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { ServerUser } from "@/lib/session"
import { cn } from "@/lib/utils"

export function SiteHeader({
  user,
  orderCount = 0,
}: {
  user: ServerUser | null
  orderCount?: number
}) {
  const router = useRouter()
  const { href, restPath, dict } = useLocale()
  const { enabled: devMode } = useDeveloperMode()
  const { resolvedTheme, setTheme } = useTheme()
  const [headerQuery, setHeaderQuery] = useState("")

  const showHeaderSearch = restPath !== "/"
  const onStore = restPath === "/" || restPath.startsWith("/shop")
  const onOrders = restPath.startsWith("/orders")
  const onPay = restPath.startsWith("/pay")
  const onAgents = restPath.startsWith("/agents")

  function handleHeaderSearch(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = headerQuery.trim()
    setHeaderQuery("")
    router.push(
      href(trimmed ? `/?q=${encodeURIComponent(trimmed)}#catalog` : "/#catalog")
    )
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-7xl flex-col px-4 sm:px-8">
        <div className="flex h-16 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-6">
            <Link
              href={href("/")}
              aria-label="Fibup Home"
              className="fibup-press shrink-0"
            >
              <FibupLogo size="sm" />
            </Link>

            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-1 md:flex"
            >
              <Link
                href={href("/")}
                aria-current={onStore ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors",
                  onStore
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                )}
              >
                <StoreIcon className="size-3.5" />
                {dict.shop}
              </Link>
              <Link
                href={href("/pay")}
                aria-current={onPay ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors",
                  onPay
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                )}
              >
                <UsersIcon className="size-3.5" />
                {dict.family}
              </Link>
              <Link
                href={href("/orders")}
                aria-current={onOrders ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors",
                  onOrders
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                )}
              >
                <ReceiptTextIcon className="size-3.5" />
                {dict.orders}
                {orderCount > 0 && (
                  <Badge
                    variant="secondary"
                    className="ml-0.5 px-1.5 text-[10px] tabular-nums"
                  >
                    {orderCount}
                  </Badge>
                )}
              </Link>
              {devMode && (
                <Link
                  href={href("/agents")}
                  aria-current={onAgents ? "page" : undefined}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors",
                    onAgents
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                  )}
                >
                  <BotIcon className="size-3.5" />
                  {dict.agents}
                </Link>
              )}
            </nav>
          </div>

          {showHeaderSearch && (
            <form
              onSubmit={handleHeaderSearch}
              className="hidden w-full max-w-xs items-center rounded-full border border-border/80 bg-muted/50 px-3.5 py-1.5 transition-colors focus-within:border-primary/40 focus-within:bg-background lg:flex"
            >
              <input
                id="header-store-search"
                name="q"
                value={headerQuery}
                onChange={(e) => setHeaderQuery(e.target.value)}
                placeholder={dict.searchPlaceholder}
                aria-label={dict.searchStore}
                className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              <button
                type="submit"
                aria-label={dict.searchAction}
                className="ml-2 text-muted-foreground transition-colors hover:text-foreground"
              >
                <SearchIcon className="size-3.5" />
              </button>
            </form>
          )}

          <div className="flex items-center gap-1.5">
            <LocalePreferences />

            <AccountDialog user={user} />

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Toggle color theme"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              className="fibup-press rounded-full"
            >
              <SunIcon className="hidden dark:block" />
              <MoonIcon className="dark:hidden" />
            </Button>
          </div>
        </div>

        {/* Compact mobile nav strip */}
        <nav
          aria-label="Mobile navigation"
          className="flex flex-wrap items-center gap-1 pb-2.5 md:hidden"
        >
          <Link
            href={href("/")}
            aria-current={onStore ? "page" : undefined}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
              onStore
                ? "bg-secondary text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {dict.shop}
          </Link>
          <Link
            href={href("/pay")}
            aria-current={onPay ? "page" : undefined}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
              onPay
                ? "bg-secondary text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {dict.family}
          </Link>
          <Link
            href={href("/orders")}
            aria-current={onOrders ? "page" : undefined}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
              onOrders
                ? "bg-secondary text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {dict.orders}
            {orderCount > 0 && (
              <span className="text-[11px] text-muted-foreground tabular-nums">
                ({orderCount})
              </span>
            )}
          </Link>
          {devMode && (
            <Link
              href={href("/agents")}
              aria-current={onAgents ? "page" : undefined}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
                onAgents
                  ? "bg-secondary text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {dict.agents}
            </Link>
          )}
        </nav>
      </div>
    </header>
  )
}
