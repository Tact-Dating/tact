import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton, SecondButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, fonts } from "../ui/theme.ts"
import { hoursOrMinutes } from "./timeLeft.ts"

/** Shortly before the chat disappears: the other person is still waiting for an answer. */
export function LastCall({
  left,
  onGoodbye,
  onAnswer,
}: {
  left: number
  onGoodbye: () => void
  onAnswer: () => void
}) {
  const texts = useTexts()
  const button = { flexGrow: 1, minHeight: 48, paddingHorizontal: 16 } as const
  return (
    <View style={{ padding: 20, borderRadius: 24, backgroundColor: colors.notice }}>
      <Text
        accessibilityRole="header"
        style={{ fontFamily: fonts.title, fontSize: 24, lineHeight: 28 }}
      >
        {texts.lastCall.title}
      </Text>
      <Text color={colors.soft} style={{ fontSize: 15, marginTop: 4, marginBottom: 16 }}>
        {texts.lastCall.text(hoursOrMinutes(Math.max(left, 1), texts))}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <SecondButton label={texts.lastCall.goodbye} onPress={onGoodbye} style={button} />
        <MainButton label={texts.lastCall.answer} onPress={onAnswer} style={button} />
      </View>
    </View>
  )
}
