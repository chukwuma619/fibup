import type { CountryCode } from "./markets"

export const PRODUCT_MARKET_BY_SLUG: Readonly<
  Record<string, CountryCode | "all">
> = {
  "mtn-nigeria": "ng",
  "airtel-nigeria": "ng",
  "glo-nigeria": "ng",
  "9mobile-nigeria": "ng",
  "nigeria-esim": "ng",
  "africa-esim": "all",
  "global-esim": "all",
  "uk-europe-esim": "all",
  "apple-gift-card": "all",
  "amazon-gift-card": "all",
  "steam-gift-card": "all",
  "playstation-gift-card": "all",
  "netflix-gift-card": "all",
  "spotify-gift-card": "all",
  "google-play-gift-card": "all",
  "uber-gift-card": "all",
  "jumia-nigeria": "ng",
  "shoprite-nigeria": "ng",
  "ikeja-electric": "ng",
  "eko-electric": "ng",
  "abuja-electric": "ng",
  dstv: "ng",
  gotv: "ng",
  startimes: "ng",
  showmax: "ng",
  "mtn-ghana": "gh",
  "telecel-ghana": "gh",
  "airteltigo-ghana": "gh",
  "ecg-ghana": "gh",
  "dstv-ghana": "gh",
  safaricom: "ke",
  "airtel-kenya": "ke",
  "kplc-kenya": "ke",
  "dstv-kenya": "ke",
  "gotv-kenya": "ke",
  "ee-uk": "gb",
  "o2-uk": "gb",
  "vodafone-uk": "gb",
  "three-uk": "gb",
  "sky-uk": "gb",
  "orange-france": "fr",
  "sfr-france": "fr",
  "bouygues-france": "fr",
  "free-france": "fr",
  "canal-plus": "fr",
}

export function isSlugAvailableInCountry(
  slug: string,
  country: CountryCode
): boolean {
  if (!Object.hasOwn(PRODUCT_MARKET_BY_SLUG, slug)) return false
  const market = PRODUCT_MARKET_BY_SLUG[slug]
  return market === "all" || market === country
}
