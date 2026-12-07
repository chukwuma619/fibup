import type { Metadata } from "next"
import { Geist_Mono, Inter } from "next/font/google"

import "./globals.css"
import { SessionBootstrap } from "@/components/auth/session-bootstrap"
import { SiteHeader } from "@/components/site-header"
import { ThemeProvider } from "@/components/theme-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import { getServerSession } from "@/lib/session"
import { cn } from "@/lib/utils"

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" })

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

export const metadata: Metadata = {
  title: {
    default: "Fibup — Pay-on-Delivery Top-Ups over Nervos Fiber",
    template: "%s | Fibup",
  },
  description:
    "Pay-on-delivery Nigerian airtime, data, prepaid electricity, and Cable TV paid in CKB over Nervos Fiber hold invoices.",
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
        <ThemeProvider>
          <TooltipProvider>
            <SessionBootstrap hasSession={session !== null} />
            <SiteHeader user={session?.user ?? null} />
            <div className="flex-1">{children}</div>
            <footer className="border-t bg-muted/30 py-6 text-xs text-muted-foreground">
              <div className="mx-auto flex max-w-6xl flex-col justify-between gap-2 px-4 sm:flex-row sm:items-center sm:px-6">
                <span>
                  Fibup — Atomic pay-on-delivery hold invoices on Nervos Fiber
                  Network (Testnet <code className="font-mono">Fibt</code>,
                  quoted at live CKB/NGN).
                </span>
                <span>
                  Non-custodial checkout · Sandbox telco &amp; utility delivery
                </span>
              </div>
            </footer>
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
