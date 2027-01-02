import { RegistryContext, useAtomSet } from "@effect/atom-react"
import { WORD_LISTS, WordLists } from "@tact/api"
import { Schema } from "effect"
import { Atom } from "effect/reactivity"
import { File, Paths } from "expo-file-system"
import { useCallback, useContext, useEffect } from "react"
import { Platform } from "react-native"
import { TactApi } from "./api.ts"
import { notice } from "./errors/notice.ts"
import { useOnReturn } from "./useOnReturn.ts"

/** In milliseconds. */
const ASKS_AGAIN_AFTER = 24 * 60 * 60 * 1000

const Kept = Schema.fromJsonString(Schema.Struct({ askedAt: Schema.Int, lists: WordLists }))
type Kept = typeof Kept.Type

const KEY = "tact-word-lists"
const file = () => new File(Paths.cache, KEY)

/** Whatever is wrong with the copy, the lists of the app itself are always there. */
const read = (): Kept | null => {
  try {
    const text =
      Platform.OS === "web" ? localStorage.getItem(KEY) : file().exists ? file().textSync() : null
    return text === null ? null : Schema.decodeSync(Kept)(text)
  } catch {
    return null
  }
}

const write = (kept: Kept) => {
  try {
    const text = Schema.encodeSync(Kept)(kept)
    if (Platform.OS === "web") localStorage.setItem(KEY, text)
    else file().write(text)
  } catch (error) {
    notice("The word lists were not kept", error)
  }
}

const keptAtom = Atom.keepAlive(
  Atom.writable(
    (): Kept | null => read(),
    (ctx, kept: Kept) => ctx.setSelf(kept),
  ),
)

/** What the phone looks for in messages and on the own profile. */
export const wordListsAtom = Atom.map(keptAtom, (kept) => kept?.lists ?? WORD_LISTS)

/** Asks for newer lists once a day. Nobody waits for it. */
export const useNewWordLists = () => {
  const registry = useContext(RegistryContext)
  const get = useAtomSet(TactApi.mutation("GetWordLists"), { mode: "promiseExit" })
  const ask = useCallback(async () => {
    const age = Date.now() - (registry.get(keptAtom)?.askedAt ?? 0)
    if (age >= 0 && age < ASKS_AGAIN_AFTER) return
    const exit = await get({ payload: undefined })
    if (exit._tag === "Failure") return
    const kept = { askedAt: Date.now(), lists: exit.value }
    registry.set(keptAtom, kept)
    write(kept)
  }, [registry, get])
  useEffect(() => void ask(), [ask])
  useOnReturn(ask)
}
