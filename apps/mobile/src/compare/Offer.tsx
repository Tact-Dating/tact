import { useAtomValue } from "@effect/atom-react"
import type { MyProfile } from "@tact/api"
import { useRouter } from "expo-router"
import { sessionAtom } from "../session.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Note } from "./Note.tsx"
import { canCompare, useOffer } from "./offer.ts"

/** Under the photos of someone who has not compared any yet. */
export function Offer({ profile }: { profile: MyProfile }) {
  const texts = useTexts()
  const router = useRouter()
  const { isOpen, close } = useOffer()
  const passed = useAtomValue(sessionAtom)?.me.faceCheck.state === "passed"
  if (!isOpen || !canCompare(profile, passed) || profile.matches?.photos.length !== 0) return null
  const { offer } = texts.compare
  return (
    <Note
      title={offer.title}
      text={offer.text}
      first={{ label: offer.later, onPress: close }}
      second={{ label: offer.more, onPress: () => router.push("/compare-photos") }}
    />
  )
}
