import { useAtomValue } from "@effect/atom-react"
import type { FaceCheck, Language } from "@tact/api"
import { useRouter } from "expo-router"
import type { ComponentType } from "react"
import { View } from "react-native"
import { sessionAtom } from "../session.ts"
import type { Texts } from "../texts/languages.ts"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { SmallButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, fonts } from "../ui/theme.ts"

const AskForCheck: ComponentType | null =
  __DEV__ || process.env.EXPO_PUBLIC_TEST_TOOLS === "yes"
    ? require("../dev/AskForCheck.tsx").AskForCheck
    : null

const day = (at: number, language: Language) =>
  new Date(at).toLocaleDateString(language === "en" ? "en-GB" : language, {
    day: "numeric",
    month: "long",
    year: "numeric",
  })

const standingText = ({ state, passedAt }: FaceCheck, texts: Texts, language: Language) => {
  if (state !== "passed") return texts.face[state]
  if (passedAt === null) return texts.face.passedToday
  const date = day(passedAt, language)
  return date === day(Date.now(), language) ? texts.face.passedToday : texts.face.passed(date)
}

/** The line in the settings. There is nothing to press once the check is passed. */
export function FaceCheckRow() {
  const router = useRouter()
  const texts = useTexts()
  const language = useLanguage()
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
        <Text look="small" color={passed ? colors.soft : colors.alarm}>
          {standingText(faceCheck, texts, language)}
        </Text>
      </View>
      {!passed && (
        <SmallButton label={texts.face.startShort} onPress={() => router.push("/face-check")} />
      )}
      {passed && AskForCheck && <AskForCheck />}
    </View>
  )
}
