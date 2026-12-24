import { useAtomSet } from "@effect/atom-react"
import type { ProfileChange } from "@tact/api"
import { problemOf } from "../account/problems.ts"
import { PROFILE_KEY, TactApi } from "../api.ts"
import { useTexts } from "../texts/useTexts.ts"

/** Saves a part of the own profile, and says in words what went wrong. */
export const useSaveProfile = () => {
  const texts = useTexts()
  const save = useAtomSet(TactApi.mutation("SaveProfile"), { mode: "promiseExit" })
  return async (change: ProfileChange) =>
    problemOf(await save({ payload: { change }, reactivityKeys: [PROFILE_KEY] }), texts)
}
