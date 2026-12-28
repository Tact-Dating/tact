import { useAtom } from "@effect/atom-react"
import { useRouter } from "expo-router"
import { useTexts } from "../texts/useTexts.ts"
import { offerAtom } from "./atoms.ts"
import { Note } from "./Note.tsx"

/** Under the photos, for someone who has not compared any yet, or has a new one since. */
export function Offer() {
  const { offer } = useTexts().compare
  const router = useRouter()
  const [kind, answer] = useAtom(offerAtom)
  if (kind === null) return null
  const { title, text, more } = offer[kind]
  return (
    <Note
      title={title}
      text={text}
      first={{ label: offer.later, onPress: () => answer("later") }}
      second={{ label: more, onPress: () => router.push("/compare-photos") }}
    />
  )
}
