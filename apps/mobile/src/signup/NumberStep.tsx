import { type PhoneNumber, readPhoneNumber } from "@tact/api"
import { useState } from "react"
import { TextInput, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { fonts, type Look, looks } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { formatPhone, retypePhone } from "./phoneFormat.ts"

export function NumberStep({
  on,
  title,
  onBack,
  onDone,
}: {
  on: Look
  title?: string
  onBack: () => void
  onDone: (phone: PhoneNumber) => Promise<string | null>
}) {
  const texts = useTexts()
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
          {title ?? texts.number.title}
        </Text>
        <Text look="lead" color={soft}>
          {texts.number.text}
        </Text>
        <Text color={text} style={{ marginTop: 10, fontFamily: fonts.strong, fontSize: 15 }}>
          {texts.number.label}
        </Text>
        <TextInput
          accessibilityLabel={texts.number.label}
          value={typed}
          onChangeText={(next) => {
            setTyped((before) => retypePhone(before, next))
            forget()
          }}
          onBlur={() => setTyped(formatPhone)}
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
        <Problem
          dark={on === "dark"}
          text={number === "foreign" ? texts.number.onlyPolish : problem}
        />
      </View>
      <MainButton
        label={texts.number.send}
        on={on}
        disabled={!isNumber || waiting}
        onPress={send}
      />
    </Screen>
  )
}
