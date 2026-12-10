import type { LanguageCode } from "@/lib/markets"

import { en, type Dictionary } from "./en"
import { fr } from "./fr"
import { ha } from "./ha"
import { sw } from "./sw"
import { zh } from "./zh"

const dictionaries: Record<LanguageCode, Dictionary> = {
  en,
  zh,
  fr,
  sw,
  ha,
}

export function getDictionary(lang: LanguageCode): Dictionary {
  return dictionaries[lang]
}
