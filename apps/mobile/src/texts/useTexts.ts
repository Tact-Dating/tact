import { useAtomValue } from "@effect/atom-react"
import { Language, nameIn } from "@tact/api"
import { Option, Schema } from "effect"
import { Atom } from "effect/reactivity"
import { getLocales, useLocales } from "expo-localization"
import { storage } from "../storage.ts"
import { pickLanguage, type Texts, textsOf } from "./languages.ts"

const KEY = "tact-language"
const decode = Schema.decodeUnknownOption(Language)

const current = Atom.make<Language | null>(Option.getOrNull(decode(storage.read(KEY)))).pipe(
  Atom.keepAlive,
)

/** The language someone picked in the settings. Null follows the phone. */
export const pickedLanguageAtom = Atom.writable(
  (get) => get(current),
  (ctx, language: Language | null) => {
    if (language === null) storage.remove(KEY)
    else storage.write(KEY, language)
    ctx.set(current, language)
  },
)

export const useLanguage = (): Language => {
  const picked = useAtomValue(pickedLanguageAtom)
  const phone = useLocales().map(({ languageCode }) => languageCode)
  return picked ?? pickLanguage(phone)
}

/** The same outside of a screen. */
export const languageNow = (): Language =>
  Option.getOrElse(decode(storage.read(KEY)), () =>
    pickLanguage(getLocales().map(({ languageCode }) => languageCode)),
  )

/** Every text of the app in the person's language. */
export const useTexts = (): Texts => textsOf[useLanguage()]

/** Every name of a person goes through this: a made-up one is shown in the reader's language. */
export const useShownName = () => {
  const language = useLanguage()
  return (name: string) => nameIn(language, name)
}
