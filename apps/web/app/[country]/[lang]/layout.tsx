import type { Metadata } from "next"
import { Geist_Mono, Inter } from "next/font/google"
import Link from "next/link"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { countOrdersForUser } from "@workspace/db/web"

import "../../globals.css"
import { AppProviders } from "@/components/app-providers"
import { SessionBootstrap } from "@/components/auth/session-bootstrap"
import { FibupLogo } from "@/components/brand-logo"
import { DeveloperModeFooterToggle } from "@/components/developer-mode-provider"
import { LocaleProvider } from "@/components/locale-provider"
import { SiteHeader } from "@/components/site-header"
import { getDictionary } from "@/lib/i18n"
import {
  CURRENCY_COOKIE,
  currencyForCountry,
  htmlLanguage,
  isCountry,
  isCurrency,
  isLanguage,
  localePath,
} from "@/lib/markets"
import { getServerSession } from "@/lib/session"
import { cn } from "@/lib/utils"

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" })

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

function resolveMetadataBase(): URL {
  const raw = process.env.BETTER_AUTH_URL?.trim() || "http://localhost:3000"
  try {
    return new URL(raw)
  } catch {
    return new URL("http://localhost:3000")
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ country: string; lang: string }>
}): Promise<Metadata> {
  const { lang } = await params
  const dict = getDictionary(isLanguage(lang) ? lang : "en")
  return {
    metadataBase: resolveMetadataBase(),
    title: {
      default: dict.metaTitle,
      template: "%s | Fibup",
    },
    description: dict.metaDescription,
  }
}

export default async function RootLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ country: string; lang: string }>
}) {
  const { country: countryParam, lang: langParam } = await params
  if (!isCountry(countryParam) || !isLanguage(langParam)) redirect("/ng/en")
  const country = countryParam
  const lang = langParam
  const dict = getDictionary(lang)
  const [session, jar] = await Promise.all([getServerSession(), cookies()])
  const currencyCookie = jar.get(CURRENCY_COOKIE)?.value
  const currency = isCurrency(currencyCookie)
    ? currencyCookie
    : currencyForCountry(country)
  const home = localePath(country, lang, "/")

  let orderCount = 0
  if (session !== null) {
    try {
      orderCount = await countOrdersForUser(session.user.id)
    } catch {
      orderCount = 0
    }
  }

  return (
    <html
      lang={htmlLanguage(lang)}
      suppressHydrationWarning
      className={cn(
        "antialiased",
        fontMono.variable,
        "font-sans",
        inter.variable
      )}
    >
      <body
        className="flex min-h-svh flex-col"
        style={
          lang === "zh"
            ? {
                fontFamily:
                  'var(--font-sans), "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif',
              }
            : undefined
        }
      >
        <AppProviders>
          <LocaleProvider
            country={country}
            lang={lang}
            currency={currency}
            dict={dict}
          >
            <SessionBootstrap hasSession={session !== null} />
            <SiteHeader user={session?.user ?? null} orderCount={orderCount} />
            <div className="flex-1">{children}</div>
            <footer className="mt-20 border-t border-border/70 bg-muted/25 py-12 text-sm text-muted-foreground">
              <div className="mx-auto flex max-w-7xl flex-col gap-10 px-4 sm:px-8">
                <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr]">
                  <div className="flex flex-col gap-3">
                    <Link href={home} className="w-fit">
                      <FibupLogo size="sm" />
                    </Link>
                    <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
                      {dict.footerBlurb}
                    </p>
                    <div className="inline-flex w-fit items-center gap-2 rounded-full border border-border/80 bg-background/80 px-3 py-1 text-xs font-medium text-foreground/85">
                      <span className="size-1.5 rounded-full bg-primary" />
                      {dict.powered}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5 text-xs">
                    <span className="font-semibold text-foreground">
                      {dict.shop}
                    </span>
                    <Link
                      href={localePath(
                        country,
                        lang,
                        "/?category=phone-refill"
                      )}
                      className="w-fit transition-colors hover:text-foreground"
                    >
                      {dict.footerRefill}
                    </Link>
                    <Link
                      href={localePath(country, lang, "/?category=esim")}
                      className="w-fit transition-colors hover:text-foreground"
                    >
                      {dict.footerEsim}
                    </Link>
                    <Link
                      href={localePath(country, lang, "/?category=gift-cards")}
                      className="w-fit transition-colors hover:text-foreground"
                    >
                      {dict.footerGifts}
                    </Link>
                    <Link
                      href={localePath(country, lang, "/?category=bills")}
                      className="w-fit transition-colors hover:text-foreground"
                    >
                      {dict.footerBills}
                    </Link>
                  </div>

                  <div className="flex flex-col gap-2.5 text-xs">
                    <span className="font-semibold text-foreground">
                      {dict.account} &amp; {dict.resources}
                    </span>
                    <Link
                      href={localePath(country, lang, "/orders")}
                      className="w-fit transition-colors hover:text-foreground"
                    >
                      {dict.yourOrders}
                    </Link>
                    <Link
                      href={localePath(country, lang, "/pay")}
                      className="w-fit transition-colors hover:text-foreground"
                    >
                      {dict.askFamily}
                    </Link>
                    <Link
                      href={localePath(country, lang, "/agents")}
                      className="w-fit transition-colors hover:text-foreground"
                    >
                      {dict.agents}
                    </Link>
                    <DeveloperModeFooterToggle />
                  </div>
                </div>

                <div className="border-t border-border/60 pt-6 text-xs text-muted-foreground">
                  {dict.heroDisclaimer}
                </div>
              </div>
            </footer>
          </LocaleProvider>
        </AppProviders>
      </body>
    </html>
  )
}
