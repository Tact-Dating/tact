import { useAtomValue } from "@effect/atom-react"
import { useRouter } from "expo-router"
import { profileAtom } from "../api.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Row } from "../ui/Row.tsx"
import { useLoaded } from "../useLoaded.ts"
import { canCompareAtom } from "./atoms.ts"

/** The line in the settings. Whoever agreed can stop it on any phone, also where nothing compares. */
export function ComparingRow() {
  const router = useRouter()
  const { setting, mark } = useTexts().compare
  const { value: profile } = useLoaded(profileAtom)
  const canCompare = useAtomValue(canCompareAtom)
  if (!profile?.matches) return null
  if (!profile.matches.agreed && !canCompare) return null
  const count = profile.matches.photos.length
  return (
    <Row
      title={setting.title}
      value={count === 0 ? setting.none : mark.title(count)}
      onPress={() => router.push("/photo-matches")}
    />
  )
}
