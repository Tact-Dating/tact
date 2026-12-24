import { useRouter } from "expo-router"
import { seenByAtom } from "../api.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Row } from "../ui/Row.tsx"
import { useLoaded } from "../useLoaded.ts"

/** The line in the settings that opens the choice. */
export function SeenByRow() {
  const texts = useTexts()
  const router = useRouter()
  const { value: seenBy, failed } = useLoaded(seenByAtom, { fresh: true })
  return (
    <Row
      title={texts.seenBy.title}
      loading={seenBy === undefined && !failed}
      value={seenBy === undefined ? " " : texts.seenBy.options[seenBy].title}
      onPress={() => router.push("/who-sees-you")}
    />
  )
}
