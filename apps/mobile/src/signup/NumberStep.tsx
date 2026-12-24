import { type PhoneNumber, readPhoneNumber } from "@tact/api"
import { useState } from "react"
import { TextInput, View } from "react-native"
import { MainButton } from "../ui/Button.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { fonts, type Look, looks } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"

const ONLY_POLISH =
  "For now we can only text Polish numbers, the ones that start with +48. Google and Apple work from anywhere."

export function NumberStep({
  on,
  title = "What's your number?",
  onBack,
  onDone,
}: {
  on: Look
  title?: string
  onBack: () => void
  onDone: (phone: PhoneNumber) => Promise<string | null>
}) {
  const [typed, setTyped] = useState("+48 ")
  const { waiting, problem, ask, forget } = useAsk()
  const { text, soft, field, line } = looks[on]
  const number = readPhoneNumber(typed)
  const isNumber = number !== "foreign" && number !== "unfinished"
  const send = () => {
    if (isNumber) void ask(() => onDone(number))
  }
  return (
    <Screen on={on} onBack={onBack}>
      <View style={{ gap: 14 }}>
        <Text look="big" color={text} accessibilityRole="header">
          {title}
        </Text>
        <Text look="lead" color={soft}>
          We send a code to check it's yours. Nobody in Tact sees your number.
        </Text>
        <Text color={text} style={{ marginTop: 10, fontFamily: fonts.strong, fontSize: 15 }}>
          Phone number
        </Text>
        <TextInput
          accessibilityLabel="Phone number"
          value={typed}
          onChangeText={(next) => {
            setTyped(next.replace(/[^+\d ]/g, ""))
            forget()
          }}
          autoFocus
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          onSubmitEditing={send}
          style={{
            height: 60,
            paddingHorizontal: 18,
            borderWidth: 1.5,
            borderColor: line,
            borderRadius: 20,
            backgroundColor: field,
            color: text,
            fontFamily: fonts.text,
            fontSize: 24,
          }}
        />
        <Problem dark={on === "dark"} text={number === "foreign" ? ONLY_POLISH : problem} />
      </View>
      <MainButton label="Send code" on={on} disabled={!isNumber || waiting} onPress={send} />
    </Screen>
  )
}
