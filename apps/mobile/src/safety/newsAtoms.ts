import { useAtomSet } from "@effect/atom-react"
import type { DecisionId, ReportId } from "@tact/api"
import { Atom } from "effect/reactivity"
import { TactApi } from "../api.ts"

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
  return (payload: {
    readonly decisions: ReadonlyArray<DecisionId>
    readonly answers: ReadonlyArray<ReportId>
  }) => {
    setRead((all) => new Set([...all, ...payload.decisions, ...payload.answers]))
    tell({ payload, reactivityKeys: [NEWS_KEY] })
  }
}
