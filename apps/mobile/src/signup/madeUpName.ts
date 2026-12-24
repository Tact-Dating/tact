import { type Language, NAME_LENGTH } from "@tact/api"
import { de } from "./names/de.ts"
import { en } from "./names/en.ts"
import { es } from "./names/es.ts"
import type { Gender, NameList } from "./names/nameList.ts"
import { pl } from "./names/pl.ts"
import { ru } from "./names/ru.ts"
import { uk } from "./names/uk.ts"

const lists: Record<Language, NameList> = { pl, en, uk, ru, de, es }

const pick = <A>(all: ReadonlyArray<A>) => all[Math.floor(Math.random() * all.length)] as A

/** A made-up name like "Paper Lantern", different from the one before. */
export const madeUpName = (language: Language, before = ""): string => {
  const { describing, things, join } = lists[language]
  const all = (["m", "f", "n"] as const).flatMap((gender: Gender) =>
    things[gender].map((thing) => ({ gender, thing })),
  )
  const { gender, thing } = pick(all)
  const name = join(pick(describing), gender, thing)
  return name === before || name.length > NAME_LENGTH.max ? madeUpName(language, before) : name
}
