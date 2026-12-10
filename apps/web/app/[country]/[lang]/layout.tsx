import type { Metadata } from "next"
import { Geist_Mono, Inter } from "next/font/google"
import Link from "next/link"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"

import "../../globals.css"
import { AppProviders } from "@/components/app-providers"
import { SessionBootstrap } from "@/components/auth/session-bootstrap"
import { FibupLogo } from "@/components/brand-logo"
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

export async function generateMetadata({
  params,
}: {
  params: Promise<{ country: string; lang: string }>
}): Promise<Metadata> {
  const { lang } = await params
  const dict = getDictionary(isLanguage(lang) ? lang : "en")
  return {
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
  const session = await getServerSession()
  const jar = await cookies()
  const currencyCookie = jar.get(CURRENCY_COOKIE)?.value
  const currency = isCurrency(currencyCookie)
    ? currencyCookie
    : currencyForCountry(country)
  const home = localePath(country, lang, "/")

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
            <SiteHeader user={session?.user ?? null} />
            <div className="flex-1">{children}</div>
            <footer className="mt-20 border-t py-14 text-sm text-muted-foreground">
              <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
                <div className="flex flex-col gap-3">
                  <Link href={home} className="w-fit">
                    <FibupLogo size="sm" />
                  </Link>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {dict.footerBlurb}
                  </p>
                  <span className="text-xs font-medium text-foreground/80">
                    {dict.powered}
                  </span>
                </div>

                <div className="flex flex-col gap-2.5 text-xs">
                  <span className="font-semibold text-foreground">{dict.shop}</span>
                  <Link
                    href={localePath(country, lang, "/?category=phone-refill")}
                    className="transition-colors hover:text-foreground"
                  >
                    {dict.footerRefill}
                  </Link>
                  <Link
                    href={localePath(country, lang, "/?category=esim")}
                    className="transition-colors hover:text-foreground"
                  >
                    {dict.footerEsim}
                  </Link>
                  <Link
                    href={localePath(country, lang, "/?category=gift-cards")}
                    className="transition-colors hover:text-foreground"
                  >
                    {dict.footerGifts}
                  </Link>
                  <Link
                    href={localePath(country, lang, "/?category=bills")}
                    className="transition-colors hover:text-foreground"
                  >
                    {dict.footerBills}
                  </Link>
                </div>

                <div className="flex flex-col gap-2.5 text-xs">
                  <span className="font-semibold text-foreground">
                    {dict.account}
                  </span>
                  <Link
                    href={localePath(country, lang, "/orders")}
                    className="transition-colors hover:text-foreground"
                  >
                    {dict.yourOrders}
                  </Link>
                  <Link
                    href={localePath(country, lang, "/pay")}
                    className="transition-colors hover:text-foreground"
                  >
                    {dict.askFamily}
                  </Link>
                </div>

                <div className="flex flex-col gap-2.5 text-xs">
                  <span className="font-semibold text-foreground">
                    {dict.resources}
                  </span>
                  <Link
                    href={localePath(country, lang, "/agents")}
                    className="transition-colors hover:text-foreground"
                  >
                    {dict.agents}
                  </Link>
                </div>
              </div>
            </footer>
          </LocaleProvider>
        </AppProviders>
      </body>
    </html>
  )
}
