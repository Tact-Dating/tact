import { useAtomSet } from "@effect/atom-react"
import { notSavedAtom } from "../offline/outbox.ts"
import { useTexts } from "../texts/useTexts.ts"
import { useLinkedCode } from "./linkedCode.ts"

/** Says why nothing happens when someone who is in Tact already opens an invitation. */
export function OnlyForNew() {
  const texts = useTexts()
  const tell = useAtomSet(notSavedAtom)
  useLinkedCode(() => tell(texts.invite.onlyForNew))
  return null
}
