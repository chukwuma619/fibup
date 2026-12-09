"use client"

import { Suspense } from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { MoonIcon, ReceiptTextIcon, SunIcon } from "lucide-react"
import { useTheme } from "next-themes"

import { AccountDialog } from "@/components/auth/account-dialog"
import { FibupLogo } from "@/components/brand-logo"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useClientOrders } from "@/lib/client-orders"
import type { ServerUser } from "@/lib/session"
import { cn } from "@/lib/utils"

const NAV_ITEMS = [
  { href: "/?category=phone-refill", category: "phone-refill", label: "Phone Refill" },
  { href: "/?category=esim", category: "esim", label: "eSIMs" },
  { href: "/?category=gift-cards", category: "gift-cards", label: "Gift Cards" },
  { href: "/?category=bills", category: "bills", label: "Bills" },
  { href: "/pay", category: null, label: "Send to Family" },
] as const

function HeaderNavLinks({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const activeCategory = pathname === "/" ? searchParams.get("category") : null

  return (
    <>
      {NAV_ITEMS.map((item) => {
        const isActive =
          item.category !== null
            ? pathname === "/" && activeCategory === item.category
            : pathname.startsWith(item.href)

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "shrink-0 rounded-xl transition-colors",
              mobile ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm",
              isActive
                ? "bg-accent font-medium text-accent-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {item.label}
          </Link>
        )
      })}
    </>
  )
}

export function SiteHeader({ user }: { user: ServerUser | null }) {
  const pathname = usePathname()
  const { resolvedTheme, setTheme } = useTheme()
  const clientOrders = useClientOrders()

  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" aria-label="Fibup Home" className="fibup-press">
            <FibupLogo size="sm" />
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            <Suspense fallback={null}>
              <HeaderNavLinks />
            </Suspense>
          </nav>
        </div>

        <div className="flex items-center gap-2">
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
              <Badge variant="secondary" className="ml-0.5 px-1.5 text-[11px] tabular-nums">
                {clientOrders.length}
              </Badge>
            )}
          </Button>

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

          <AccountDialog user={user} />
        </div>
      </div>

      <nav className="flex items-center gap-1 overflow-x-auto border-t px-4 py-1.5 md:hidden">
        <Suspense fallback={null}>
          <HeaderNavLinks mobile />
        </Suspense>
      </nav>
    </header>
  )
}
