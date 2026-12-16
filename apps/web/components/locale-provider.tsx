"use client"

import {
  Suspense,
  createContext,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import type { Dictionary } from "@/lib/i18n/en"
import {
  CURRENCY_COOKIE,
  LOCALE_SOURCE_COOKIE,
  detectBrowserLocale,
  isCurrency,
  localePath,
  readCookie,
  splitLocalePath,
  writeLocaleCookies,
  type CountryCode,
  type CurrencyCode,
  type LanguageCode,
} from "@/lib/markets"

type LocaleValue = {
  country: CountryCode
  lang: LanguageCode
  currency: CurrencyCode
  dict: Dictionary
  href: (path: string) => string
  restPath: string
}

const LocaleContext = createContext<LocaleValue | null>(null)

export function LocaleProvider({
  country,
  lang,
  currency,
  dict,
  children,
}: {
  country: CountryCode
  lang: LanguageCode
  currency: CurrencyCode
  dict: Dictionary
  children: ReactNode
}) {
  const pathname = usePathname()
  const restPath = splitLocalePath(pathname).rest

  const value = useMemo<LocaleValue>(
    () => ({
      country,
      lang,
      currency,
      dict,
      restPath,
      href: (path: string) => localePath(country, lang, path),
    }),
    [country, lang, currency, dict, restPath]
  )

  return (
    <LocaleContext.Provider value={value}>
      {children}
      <Suspense fallback={null}>
        <LocaleRefine country={country} lang={lang} />
      </Suspense>
    </LocaleContext.Provider>
  )
}

export function useLocale(): LocaleValue {
  const value = useContext(LocaleContext)
  if (value === null) {
    throw new Error("useLocale must be used within LocaleProvider")
  }
  return value
}

/**
 * Accept-Language picks the first pass on the server. This corrects it with
 * navigator.languages and the timezone when the shopper has not saved a choice.
 */
function LocaleRefine({
  country,
  lang,
}: {
  country: CountryCode
  lang: LanguageCode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  useEffect(() => {
    if (readCookie(LOCALE_SOURCE_COOKIE) === "manual") return
    const detected = detectBrowserLocale()
    const currencyCookie = readCookie(CURRENCY_COOKIE)
    const currency = isCurrency(currencyCookie) ? currencyCookie : undefined
    const { rest } = splitLocalePath(pathname)
    // Never redirect deep links for country-specific products, pay links, or order receipts.
    if (
      rest.startsWith("/shop/") ||
      rest.startsWith("/pay/") ||
      rest.startsWith("/orders/")
    ) {
      return
    }
    if (detected.country === country && detected.lang === lang) {
      writeLocaleCookies(detected, "browser", currency)
      return
    }
    writeLocaleCookies(detected, "browser", currency)
    const query = searchParams.toString()
    const hash = window.location.hash
    router.replace(
      `${localePath(detected.country, detected.lang, rest)}${query ? `?${query}` : ""}${hash}`
    )
  }, [country, lang, pathname, router, searchParams])

  return null
}
