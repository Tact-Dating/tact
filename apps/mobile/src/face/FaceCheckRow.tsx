import { useAtomValue } from "@effect/atom-react"
import type { FaceCheck } from "@tact/api"
import { useRouter } from "expo-router"
import type { ComponentType } from "react"
import { View } from "react-native"
import { sessionAtom } from "../session.ts"
import { SmallButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, fonts } from "../ui/theme.ts"
import { texts } from "./texts.ts"

const AskForCheck: ComponentType | null = __DEV__
  ? require("../dev/AskForCheck.tsx").AskForCheck
  : null

const day = (at: number) =>
  new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })

const standingText = ({ state, passedAt }: FaceCheck) => {
  if (state !== "passed") return texts[state]
  if (passedAt === null || day(passedAt) === day(Date.now())) return texts.passedToday
  return texts.passed(day(passedAt))
}

/** The line in the settings. There is nothing to press once the check is passed. */
export function FaceCheckRow() {
  const router = useRouter()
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
        <Text style={{ fontFamily: fonts.strong }}>{texts.setting}</Text>
        <Text look="small" color={passed ? colors.soft : colors.alarm}>
          {standingText(faceCheck)}
        </Text>
      </View>
      {!passed && (
        <SmallButton label={texts.startShort} onPress={() => router.push("/face-check")} />
      )}
      {passed && AskForCheck && <AskForCheck />}
    </View>
  )
}
