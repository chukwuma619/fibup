import type { Metadata } from "next"
import { Geist_Mono, Inter } from "next/font/google"
import Link from "next/link"

import "./globals.css"
import { AppProviders } from "@/components/app-providers"
import { SessionBootstrap } from "@/components/auth/session-bootstrap"
import { FibupLogo } from "@/components/brand-logo"
import { SiteHeader } from "@/components/site-header"
import { getServerSession } from "@/lib/session"
import { cn } from "@/lib/utils"

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" })

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

export const metadata: Metadata = {
  title: {
    default: "Fibup — Live on CKB | Airtime, eSIMs, Gift Cards & Bills",
    template: "%s | Fibup",
  },
  description:
    "Buy Nigerian airtime, mobile data, travel eSIMs, digital gift cards, and pay electricity & TV bills instantly with Nervos Fiber.",
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const session = await getServerSession()

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(
        "antialiased",
        fontMono.variable,
        "font-sans",
        inter.variable
      )}
    >
      <body className="flex min-h-svh flex-col">
        <AppProviders>
          <SessionBootstrap hasSession={session !== null} />
          <SiteHeader user={session?.user ?? null} />
          <div className="flex-1">{children}</div>
          <footer className="border-t bg-card/60 py-10 text-sm text-muted-foreground">
            <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
              <div className="flex flex-col gap-3">
                <Link href="/" className="w-fit">
                  <FibupLogo size="sm" />
                </Link>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Spend CKB on airtime, eSIMs, gift cards, and everyday bills —
                  delivered instantly over Nervos Fiber.
                </p>
                <span className="text-xs font-medium text-foreground/80">
                  Powered by Nervos Fiber
                </span>
              </div>

              <div className="flex flex-col gap-2.5 text-xs">
                <span className="font-semibold text-foreground">Shop</span>
                <Link
                  href="/?category=phone-refill"
                  className="transition-colors hover:text-foreground"
                >
                  Phone Refill
                </Link>
                <Link
                  href="/?category=esim"
                  className="transition-colors hover:text-foreground"
                >
                  eSIMs
                </Link>
                <Link
                  href="/?category=gift-cards"
                  className="transition-colors hover:text-foreground"
                >
                  Gift Cards
                </Link>
                <Link
                  href="/?category=bills"
                  className="transition-colors hover:text-foreground"
                >
                  Bills &amp; Utilities
                </Link>
              </div>

              <div className="flex flex-col gap-2.5 text-xs">
                <span className="font-semibold text-foreground">Account</span>
                <Link
                  href="/orders"
                  className="transition-colors hover:text-foreground"
                >
                  Your Orders
                </Link>
                <Link
                  href="/pay"
                  className="transition-colors hover:text-foreground"
                >
                  Ask Family to Pay
                </Link>
              </div>

              <div className="flex flex-col gap-2.5 text-xs">
                <span className="font-semibold text-foreground">Resources</span>
                <Link
                  href="/evidence"
                  className="transition-colors hover:text-foreground"
                >
                  Security &amp; Proof
                </Link>
                <Link
                  href="/agents"
                  className="transition-colors hover:text-foreground"
                >
                  402 Agent API
                </Link>
              </div>
            </div>
          </footer>
        </AppProviders>
      </body>
    </html>
  )
}
