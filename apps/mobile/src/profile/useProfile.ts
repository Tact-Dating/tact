import { useAtomSet } from "@effect/atom-react"
import type { ProfileChange } from "@tact/api"
import { problemOf } from "../account/problems.ts"
import { useAhead } from "../ahead.ts"
import { PROFILE_KEY, profileAhead, TactApi } from "../api.ts"
import { useTexts } from "../texts/useTexts.ts"

/** Saves a part of the own profile, and says in words what went wrong. */
export const useSaveProfile = () => {
  const texts = useTexts()
  const save = useAtomSet(TactApi.mutation("SaveProfile"), { mode: "promiseExit" })
  return async (change: ProfileChange) =>
    problemOf(await save({ payload: { change }, reactivityKeys: [PROFILE_KEY] }), texts)
}

/** The same without waiting for the server. Says if it was saved. */
export const useChangeProfile = () => {
  const change = useAhead(profileAhead)
  const save = useAtomSet(TactApi.mutation("SaveProfile"), { mode: "promiseExit" })
  return (part: ProfileChange) =>
    change(
      (profile) => ({ ...profile, details: { ...profile.details, ...part } }),
      () => save({ payload: { change: part }, reactivityKeys: [PROFILE_KEY] }),
    )
}
