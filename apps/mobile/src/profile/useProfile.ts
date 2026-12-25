import { useAtomSet } from "@effect/atom-react"
import type { ProfileChange } from "@tact/api"
import { Exit } from "effect"
import { problemOf } from "../account/problems.ts"
import { useTakeAnswer } from "../ahead.ts"
import { FEED_KEY, profileAhead, TactApi } from "../api.ts"
import { useSendBehind } from "../offline/outbox.ts"
import { useTexts } from "../texts/useTexts.ts"

/** Who they are and want to meet also decides who is in the feed. */
const calling = (change: ProfileChange) => ({
  payload: { change },
  ...((change.sex ?? change.wantsToMeet) && { reactivityKeys: [FEED_KEY] }),
})

/** Saves a part of the own profile, and says in words what went wrong. */
export const useSaveProfile = () => {
  const texts = useTexts()
  const save = useAtomSet(TactApi.mutation("SaveProfile"), { mode: "promiseExit" })
  const take = useTakeAnswer(profileAhead)
  return async (change: ProfileChange) => {
    const exit = await save(calling(change))
    if (Exit.isSuccess(exit)) take(exit.value)
    return problemOf(exit, texts)
  }
}

/** The same without waiting for the server. Says if it was saved, or will be later. */
export const useChangeProfile = () => {
  const send = useSendBehind()
  return async (change: ProfileChange) =>
    (await send({ _tag: "SaveProfile", change }))._tag !== "Refused"
}
