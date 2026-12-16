import { NextResponse, type NextRequest } from "next/server"

import {
  COUNTRY_COOKIE,
  LANGUAGE_COOKIE,
  LOCALE_SOURCE_COOKIE,
  isCountry,
  isLanguage,
  localePath,
  resolveServerLocale,
  type CountryCode,
  type LanguageCode,
} from "@/lib/markets"

/**
 * Locale routing follows the Next.js internationalization guide:
 * read Accept-Language, then redirect into /[country]/[lang].
 * A saved cookie wins over the header. The client later refines the
 * country with navigator.languages and the timezone.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (
    pathname.startsWith("/api") ||
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico" ||
    pathname.includes("/opengraph-image")
  ) {
    return NextResponse.next()
  }

  const segments = pathname.split("/")
  const head = segments[1] ?? ""
  const second = segments[2] ?? ""

  if (isCountry(head) && isLanguage(second)) {
    if (request.cookies.get(LOCALE_SOURCE_COOKIE)?.value === "manual") {
      return NextResponse.next()
    }
    return withLocaleCookies(NextResponse.next(), head, second)
  }

  const resolved = resolveServerLocale({
    countryCookie: request.cookies.get(COUNTRY_COOKIE)?.value,
    langCookie: request.cookies.get(LANGUAGE_COOKIE)?.value,
    acceptLanguage: request.headers.get("accept-language"),
  })

  let country: CountryCode = resolved.country
  const lang: LanguageCode = resolved.lang
  let rest = pathname

  if (isCountry(head)) {
    country = head
    const restSegments = segments
      .slice(2)
      .filter((segment) => segment.length > 0)
    rest = restSegments.length > 0 ? `/${restSegments.join("/")}` : "/"
  }

  const url = request.nextUrl.clone()
  url.pathname =
    localePath(country, lang, rest === "/" ? "/" : rest).split("?")[0] ?? "/"
  return withLocaleCookies(NextResponse.redirect(url), country, lang)
}

function withLocaleCookies(
  response: NextResponse,
  country: CountryCode,
  lang: LanguageCode
) {
  const options = {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
  }
  response.cookies.set(COUNTRY_COOKIE, country, options)
  response.cookies.set(LANGUAGE_COOKIE, lang, options)
  return response
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
}
