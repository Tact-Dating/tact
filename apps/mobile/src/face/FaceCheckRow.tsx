import { useAtomValue } from "@effect/atom-react"
import type { FaceCheck } from "@tact/api"
import { useRouter } from "expo-router"
import type { ComponentType } from "react"
import { sessionAtom } from "../session.ts"
import { dayText } from "../texts/dayText.ts"
import type { Texts } from "../texts/languages.ts"
import { useTexts } from "../texts/useTexts.ts"
import { SmallButton } from "../ui/Button.tsx"
import { Row } from "../ui/Row.tsx"
import { colors } from "../ui/theme.ts"

const AskForCheck: ComponentType | null =
  __DEV__ || process.env.EXPO_PUBLIC_TEST_TOOLS === "yes"
    ? require("../dev/AskForCheck.tsx").AskForCheck
    : null

const standingText = ({ state, passedAt }: FaceCheck, texts: Texts) => {
  if (state !== "passed") return texts.face[state]
  const today = dayText(Date.now(), texts)
  const day = passedAt === null ? today : dayText(passedAt, texts)
  return day === today ? texts.face.passedToday : texts.face.passed(day)
}

/** The line in the settings. There is nothing to press once the check is passed. */
export function FaceCheckRow() {
  const router = useRouter()
  const texts = useTexts()
  const faceCheck = useAtomValue(sessionAtom)?.me.faceCheck
  if (faceCheck === undefined) return null
  const passed = faceCheck.state === "passed"
  return (
    <Row
      title={texts.face.setting}
      value={standingText(faceCheck, texts)}
      valueColor={passed ? colors.quiet : colors.rose}
      end={
        passed ? (
          AskForCheck && <AskForCheck />
        ) : (
          <SmallButton label={texts.face.startShort} onPress={() => router.push("/face-check")} />
        )
      }
    />
  )
}
