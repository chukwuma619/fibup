"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  countryLabel,
  currencyLabel,
  languageLabel,
} from "@/lib/i18n/labels"
import {
  COUNTRY_CODES,
  CURRENCY_CODES,
  LANGUAGE_CODES,
  countryFlag,
  currencyForCountry,
  localePath,
  writeLocaleCookies,
  type CountryCode,
  type CurrencyCode,
  type LanguageCode,
} from "@/lib/markets"
import { productAvailableIn, getProductBySlug } from "@/lib/store-catalog"

import { useLocale } from "./locale-provider"

export function LocalePreferences() {
  const router = useRouter()
  const { country, lang, currency, dict, restPath } = useLocale()
  const [open, setOpen] = useState(false)
  const [draftCountry, setDraftCountry] = useState<CountryCode>(country)
  const [draftLang, setDraftLang] = useState<LanguageCode>(lang)
  const [draftCurrency, setDraftCurrency] = useState<CurrencyCode>(currency)

  function openDialog() {
    setDraftCountry(country)
    setDraftLang(lang)
    setDraftCurrency(currency)
    setOpen(true)
  }

  function onCountryChange(next: CountryCode) {
    setDraftCountry(next)
    setDraftCurrency(currencyForCountry(next))
  }

  const destination = useMemo(() => {
    const shopMatch = /^\/shop\/([^/?#]+)/.exec(restPath)
    const slug = shopMatch?.[1]
    if (slug) {
      const product = getProductBySlug(slug)
      if (!product || !productAvailableIn(product, draftCountry)) {
        return localePath(draftCountry, draftLang, "/")
      }
    }
    return localePath(draftCountry, draftLang, restPath || "/")
  }, [draftCountry, draftLang, restPath])

  function save() {
    writeLocaleCookies(
      { country: draftCountry, lang: draftLang },
      "manual",
      draftCurrency
    )
    setOpen(false)
    router.push(destination)
  }

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className="fibup-press inline-flex h-8 items-center gap-1.5 rounded-full px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:px-2.5"
        aria-label={dict.prefsTitle}
      >
        <span aria-hidden="true">{countryFlag(country)}</span>
        <span>
          {lang.toUpperCase()} / {currency}
        </span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{dict.prefsTitle}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
              {dict.prefsCountry}
              <select
                value={draftCountry}
                onChange={(event) =>
                  onCountryChange(event.target.value as CountryCode)
                }
                className="h-11 rounded-xl border bg-background px-3 text-sm text-foreground"
              >
                {COUNTRY_CODES.map((code) => (
                  <option key={code} value={code}>
                    {countryFlag(code)} {countryLabel(dict, code)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
              {dict.prefsLanguage}
              <select
                value={draftLang}
                onChange={(event) =>
                  setDraftLang(event.target.value as LanguageCode)
                }
                className="h-11 rounded-xl border bg-background px-3 text-sm text-foreground"
              >
                {LANGUAGE_CODES.map((code) => (
                  <option key={code} value={code}>
                    {languageLabel(dict, code)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
              {dict.prefsCurrency}
              <select
                value={draftCurrency}
                onChange={(event) =>
                  setDraftCurrency(event.target.value as CurrencyCode)
                }
                className="h-11 rounded-xl border bg-background px-3 text-sm text-foreground"
              >
                {CURRENCY_CODES.map((code) => (
                  <option key={code} value={code}>
                    {currencyLabel(dict, code)}
                  </option>
                ))}
              </select>
            </label>
            <Button type="button" className="h-11 rounded-full" onClick={save}>
              {dict.prefsSave}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
