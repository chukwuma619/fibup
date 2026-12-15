export const LEGACY_NETWORK_SLUG_MAP: Readonly<Record<string, string>> = {
  mtn: "mtn-nigeria",
  airtel: "airtel-nigeria",
  glo: "glo-nigeria",
  etisalat: "9mobile-nigeria",
  "nigeria-esim": "nigeria-esim",
  "africa-esim": "africa-esim",
  "global-esim": "global-esim",
  "europe-esim": "uk-europe-esim",
  apple: "apple-gift-card",
  amazon: "amazon-gift-card",
  steam: "steam-gift-card",
  playstation: "playstation-gift-card",
  netflix: "netflix-gift-card",
  spotify: "spotify-gift-card",
  "google-play": "google-play-gift-card",
  uber: "uber-gift-card",
  jumia: "jumia-nigeria",
  shoprite: "shoprite-nigeria",
  "ikeja-electric": "ikeja-electric",
  "eko-electric": "eko-electric",
  "abuja-electric": "abuja-electric",
  dstv: "dstv",
  gotv: "gotv",
  startimes: "startimes",
  showmax: "showmax",
}

export function resolveSlugFromLegacyQuery(
  product?: string,
  network?: string
): string | null {
  if (!product && !network) return null
  if (network && Object.hasOwn(LEGACY_NETWORK_SLUG_MAP, network)) {
    return LEGACY_NETWORK_SLUG_MAP[network]!
  }
  switch (product) {
    case "airtime":
    case "data":
      return "mtn-nigeria"
    case "electricity":
      return "ikeja-electric"
    case "tv":
      return "dstv"
    case "esim":
      return "esim-nigeria"
    case "gift-card":
      return "amazon"
    default:
      return null
  }
}
