"use client"

import { Suspense, useMemo, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { countryLabel, currencyLabel, languageLabel } from "@/lib/i18n/labels"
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
import { getProductBySlug, productAvailableIn } from "@/lib/store-catalog"

import { useLocale } from "./locale-provider"

export function LocalePreferences() {
  return (
    <Suspense fallback={null}>
      <LocalePreferencesInner />
    </Suspense>
  )
}

function LocalePreferencesInner() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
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
    const query = searchParams.toString()
    const suffix = query ? `?${query}` : ""
    const shopMatch = /^\/shop\/([^/?#]+)/.exec(restPath)
    const slug = shopMatch?.[1]
    if (slug) {
      const product = getProductBySlug(slug)
      if (!product || !productAvailableIn(product, draftCountry)) {
        return localePath(draftCountry, draftLang, "/")
      }
    }
    return localePath(draftCountry, draftLang, `${restPath || "/"}${suffix}`)
  }, [draftCountry, draftLang, restPath, searchParams])

  const countryItems = useMemo(
    () =>
      COUNTRY_CODES.map((code) => ({
        value: code,
        label: `${countryFlag(code)} ${countryLabel(dict, code)}`,
      })),
    [dict]
  )

  const languageItems = useMemo(
    () =>
      LANGUAGE_CODES.map((code) => ({
        value: code,
        label: languageLabel(dict, code),
      })),
    [dict]
  )

  const currencyItems = useMemo(
    () =>
      CURRENCY_CODES.map((code) => ({
        value: code,
        label: currencyLabel(dict, code),
      })),
    [dict]
  )

  function save() {
    writeLocaleCookies(
      { country: draftCountry, lang: draftLang },
      "manual",
      draftCurrency
    )
    setOpen(false)
    const currentQuery = searchParams.toString()
    const currentUrl = currentQuery ? `${pathname}?${currentQuery}` : pathname
    if (destination === currentUrl) {
      router.refresh()
    } else {
      router.push(destination)
      router.refresh()
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className="fibup-press inline-flex h-8 items-center gap-1.5 rounded-full border border-border/70 bg-muted/40 px-2.5 text-xs font-medium text-foreground/85 transition-colors hover:bg-muted hover:text-foreground"
      >
        <span className="sr-only">{dict.prefsTitle}: </span>
        <span aria-hidden="true">{countryFlag(country)}</span>
        <span className="tabular-nums">
          {lang.toUpperCase()} · {currency}
        </span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{dict.prefsTitle}</DialogTitle>
          </DialogHeader>
          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel>{dict.prefsCountry}</FieldLabel>
              <Select
                items={countryItems}
                value={draftCountry}
                onValueChange={(value) => {
                  if (value) onCountryChange(value as CountryCode)
                }}
              >
                <SelectTrigger className="h-10 w-full rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {countryItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel>{dict.prefsLanguage}</FieldLabel>
              <Select
                items={languageItems}
                value={draftLang}
                onValueChange={(value) => {
                  if (value) setDraftLang(value as LanguageCode)
                }}
              >
                <SelectTrigger className="h-10 w-full rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {languageItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel>{dict.prefsCurrency}</FieldLabel>
              <Select
                items={currencyItems}
                value={draftCurrency}
                onValueChange={(value) => {
                  if (value) setDraftCurrency(value as CurrencyCode)
                }}
              >
                <SelectTrigger className="h-10 w-full rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {currencyItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            <Button
              type="button"
              size="lg"
              className="fibup-press mt-1 h-11 w-full rounded-full"
              onClick={save}
            >
              {dict.prefsSave}
            </Button>
          </FieldGroup>
        </DialogContent>
      </Dialog>
    </>
  )
}
