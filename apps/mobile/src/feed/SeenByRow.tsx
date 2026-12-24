import { useAtomValue } from "@effect/atom-react"
import { AsyncResult } from "effect/reactivity"
import { useRouter } from "expo-router"
import { seenByAtom } from "../api.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Row } from "../ui/Row.tsx"

/** The line in the settings that opens the choice. */
export function SeenByRow() {
  const texts = useTexts()
  const router = useRouter()
  const result = useAtomValue(seenByAtom)
  return (
    <Row
      title={texts.seenBy.title}
      value={AsyncResult.isSuccess(result) ? texts.seenBy.options[result.value].title : " "}
      onPress={() => router.push("/who-sees-you")}
    />
  )
}
