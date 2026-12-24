import { type PhoneNumber, readPhoneNumber } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { Field } from "../ui/Field.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { formatPhone, retypePhone } from "./phoneFormat.ts"

export function NumberStep({
  title,
  onBack,
  onDone,
}: {
  title?: string
  onBack: () => void
  onDone: (phone: PhoneNumber) => Promise<string | null>
}) {
  const texts = useTexts()
  const [typed, setTyped] = useState("+48 ")
  const { waiting, problem, ask, forget } = useAsk()
  const number = readPhoneNumber(typed)
  const isNumber = number !== "foreign" && number !== "unfinished"
  const send = () => {
    if (isNumber) void ask(() => onDone(number))
  }
  return (
    <Screen onBack={onBack}>
      <View style={{ gap: 10 }}>
        <Text look="title" accessibilityRole="header">
          {title ?? texts.number.title}
        </Text>
        <Text color={colors.quiet}>{texts.number.text}</Text>
        <Text look="label" style={{ marginTop: 16 }}>
          {texts.number.label}
        </Text>
        <Field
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
        />
        <Problem text={number === "foreign" ? texts.number.onlyPolish : problem} />
      </View>
      <MainButton
        label={texts.number.send}
        disabled={!isNumber}
        waiting={waiting && texts.loading.sendCode}
        onPress={send}
      />
    </Screen>
  )
}
