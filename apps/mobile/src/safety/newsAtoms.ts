import { useAtomSet } from "@effect/atom-react"
import type { Decision, ReportId } from "@tact/api"
import { Atom } from "effect/reactivity"
import { TactApi } from "../api.ts"
import { readKey } from "./news.ts"

export const NEWS_KEY = "safetyNews"

/** What moderators decided and this person has not read. */
export const safetyNewsAtom = TactApi.query("GetSafetyNews", undefined, {
  reactivityKeys: [NEWS_KEY],
})

/** Read on this phone, also when the server doesn't know it yet. */
export const readNewsAtom = Atom.keepAlive(Atom.make<ReadonlySet<string>>(new Set<string>()))

export const useMarkRead = () => {
  const setRead = useAtomSet(readNewsAtom)
  const tell = useAtomSet(TactApi.mutation("ReadSafetyNews"))
  return (read: {
    readonly decisions: ReadonlyArray<Decision>
    readonly answers: ReadonlyArray<ReportId>
  }) => {
    setRead((all) => new Set([...all, ...read.decisions.map(readKey), ...read.answers]))
    const payload = { decisions: read.decisions.map(({ id }) => id), answers: read.answers }
    tell({ payload, reactivityKeys: [NEWS_KEY] })
  }
}
