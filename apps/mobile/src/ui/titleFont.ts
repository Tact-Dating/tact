import type { Language } from "@tact/api"
import { fonts } from "./theme.ts"

/** The serif that has the letters of `text`. A name can be in another alphabet than the app. */
export const titleFont = (text: unknown, language: Language) =>
  language === "uk" || language === "ru" || /[\u0400-\u04FF]/.test(String(text))
    ? fonts.cyrillicTitle
    : fonts.title
