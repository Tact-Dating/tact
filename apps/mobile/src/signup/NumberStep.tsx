import { type PhoneNumber, readPhoneNumber } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { Field } from "../ui/Field.tsx"
import { Missing, useMissing } from "../ui/Missing.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { useAsk } from "../useAsk.ts"
import { formatPhone, retypePhone } from "./phoneFormat.ts"

export function NumberStep({
  title,
  text,
  onBack,
  onDone,
}: {
  title?: string
  text?: string
  onBack: () => void
  onDone: (phone: PhoneNumber) => Promise<string | null>
}) {
  const texts = useTexts()
  const [typed, setTyped] = useState("+48 ")
  const { waiting, problem, ask, forget } = useAsk()
  const { blocked, note: needs } = useNeedsInternet()
  const number = readPhoneNumber(typed)
  const isNumber = number !== "foreign" && number !== "unfinished"
  const { isReady, gapOf } = useMissing({
    number: isNumber
      ? null
      : number === "foreign"
        ? texts.number.otherCountry
        : texts.missing.number,
  })
  const send = () => {
    if (!blocked && isReady() && isNumber) void ask(() => onDone(number))
  }
  return (
    <Screen onBack={onBack}>
      <View style={{ gap: 12 }}>
        <Text look="title" accessibilityRole="header">
          {title ?? texts.number.title}
        </Text>
        <Text look="lead" color="soft" style={{ marginBottom: 18 }}>
          {text ?? texts.number.text}
        </Text>
        <Missing
          gap={gapOf("number")}
          otherwise={<Problem text={number === "foreign" ? texts.number.otherCountry : problem} />}
        >
          <Field
            label={texts.number.label}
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
        </Missing>
      </View>
      <View style={{ gap: 14 }}>
        {needs}
        <MainButton
          label={texts.number.send}
          disabled={blocked}
          waiting={waiting && texts.loading.sendCode}
          onPress={send}
        />
      </View>
    </Screen>
  )
}
