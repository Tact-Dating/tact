import { useAtomValue } from "@effect/atom-react"
import type { FaceCheck } from "@tact/api"
import { useRouter } from "expo-router"
import type { ComponentType } from "react"
import { View } from "react-native"
import { sessionAtom } from "../session.ts"
import { dayText } from "../texts/dayText.ts"
import type { Texts } from "../texts/languages.ts"
import { useTexts } from "../texts/useTexts.ts"
import { SmallButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, fonts } from "../ui/theme.ts"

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
    <View
      style={{
        minHeight: 64,
        paddingVertical: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        borderBottomWidth: 1,
        borderColor: colors.hairline,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: fonts.strong }}>{texts.face.setting}</Text>
        <Text look="small" color={passed ? colors.soft : colors.danger}>
          {standingText(faceCheck, texts)}
        </Text>
      </View>
      {!passed && (
        <SmallButton label={texts.face.startShort} onPress={() => router.push("/face-check")} />
      )}
      {passed && AskForCheck && <AskForCheck />}
    </View>
  )
}
