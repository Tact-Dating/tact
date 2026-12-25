import { useAtomValue } from "@effect/atom-react"
import { useRouter } from "expo-router"
import { seenByAtom } from "../api.ts"
import { sessionAtom } from "../session.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Row } from "../ui/Row.tsx"
import { useLoaded } from "../useLoaded.ts"

/** The line in the settings that opens the choice. */
export function SeenByRow() {
  const texts = useTexts()
  const router = useRouter()
  const { value: seenBy, failed } = useLoaded(seenByAtom, { fresh: true })
  const passed = useAtomValue(sessionAtom)?.me.faceCheck.state === "passed"
  const { options, everyoneNow, nobodyYet } = texts.seenBy
  const value = () => {
    if (seenBy === undefined) return " "
    if (!passed && seenBy !== "nobody") return nobodyYet
    return seenBy === "everyone" ? everyoneNow : options[seenBy].title
  }
  return (
    <Row
      title={texts.seenBy.title}
      loading={seenBy === undefined && !failed}
      value={value()}
      onPress={() => router.push("/who-sees-you")}
    />
  )
}
