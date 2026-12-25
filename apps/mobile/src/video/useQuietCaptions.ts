import { RegistryContext, useAtomSet } from "@effect/atom-react"
import { captionsHideContact, Language, type PhotoId } from "@tact/api"
import { Exit } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useContext } from "react"
import { PROFILE_KEY, profileAtom, TactApi } from "../api.ts"
import { writeDownAny } from "../speech/writeDown.ts"
import { useLanguage } from "../texts/useTexts.ts"
import { wordListsAtom } from "../wordLists.ts"
import { cleanCaptions } from "./captions.ts"

/**
 * Writes down what is said in a video that is on the profile already, and adds it as
 * captions. Nobody waits for it or hears about it: without words, or on a phone that
 * can't do it, the video just has none. Goes on after the screen is closed.
 */
export const useQuietCaptions = (spoken: ReadonlyArray<string>) => {
  const own = useLanguage()
  const registry = useContext(RegistryContext)
  const save = useAtomSet(TactApi.mutation("CaptionVideo"), { mode: "promiseExit" })
  return async (id: PhotoId, uri: string) => {
    const languages = Language.literals.filter((each) => each === own || spoken.includes(each))
    const captions = cleanCaptions(await writeDownAny(uri, languages))
    if (captions.length === 0 || captionsHideContact(captions, registry.get(wordListsAtom))) return
    // Meanwhile someone may have typed their own, or taken the video away.
    const video = AsyncResult.getOrElse(registry.get(profileAtom), () => null)?.video
    if (video?.id !== id || video.captions.length > 0) return
    const saved = await save({ payload: { id, captions }, reactivityKeys: [PROFILE_KEY] })
    if (Exit.isFailure(saved)) console.warn("The captions were not saved", saved.cause)
  }
}
