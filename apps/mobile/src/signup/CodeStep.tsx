import { CODE_LENGTH } from "@tact/api"
import { type ComponentType, useState } from "react"
import { TextInput, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { fonts, type Look, looks } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { formatPhone } from "./phoneFormat.ts"

const FillInCode: ComponentType<{
  ending: string
  on: Look
  onCode: (code: string) => void
}> | null =
  __DEV__ || process.env.EXPO_PUBLIC_TEST_TOOLS === "yes"
    ? require("../dev/FillInCode.tsx").FillInCode
    : null

export function CodeStep({
  on,
  to,
  onBack,
  onAgain,
  onDone,
}: {
  on: Look
  /** The number, or the hidden form of it. */
  to: string
  onBack: () => void
  onAgain: () => Promise<string | null>
  onDone: (code: string) => Promise<string | null>
}) {
  const texts = useTexts()
  const [code, setCode] = useState("")
  const [sentAgain, setSentAgain] = useState(false)
  const { waiting, problem, ask, forget } = useAsk()
  const { text, soft, field, line } = looks[on]
  const ready = code.length === CODE_LENGTH && !waiting
  const check = () => {
    if (ready) void ask(() => onDone(code))
  }
  return (
    <Screen on={on} onBack={onBack}>
      <View style={{ gap: 14 }}>
        <Text look="big" color={text} accessibilityRole="header">
          {texts.code.title}
        </Text>
        <Text look="lead" color={soft}>
          {texts.code.sentTo(spaced(to))}
        </Text>
        <TextInput
          accessibilityLabel={texts.code.label}
          value={code}
          onChangeText={(next) => {
            setCode(next.replace(/\D/g, "").slice(0, CODE_LENGTH))
            forget()
          }}
          autoFocus
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          placeholder="······"
          placeholderTextColor={line}
          onSubmitEditing={check}
          style={{
            height: 76,
            marginTop: 10,
            borderWidth: 1.5,
            borderColor: line,
            borderRadius: 20,
            backgroundColor: field,
            color: text,
            fontFamily: fonts.title,
            fontSize: 38,
            letterSpacing: 10,
            textAlign: "center",
            fontVariant: ["lining-nums", "tabular-nums"],
          }}
        />
        <Problem dark={on === "dark"} text={problem} />
        <LinkButton
          label={sentAgain ? texts.code.sentAgain : texts.code.again}
          on={on}
          disabled={waiting}
          onPress={() =>
            ask(async () => {
              const problem = await onAgain()
              setSentAgain(problem === null)
              if (problem === null) setCode("")
              return problem
            })
          }
          style={{ alignSelf: "center" }}
        />
      </View>
      <View style={{ gap: 12 }}>
        {FillInCode && <FillInCode ending={to.slice(-3)} on={on} onCode={setCode} />}
        <MainButton label={texts.common.continue} on={on} disabled={!ready} onPress={check} />
      </View>
    </Screen>
  )
}

/** Groups a whole number; a hidden one is grouped already. It never breaks in two lines. */
const spaced = (to: string) => (/^\+\d+$/.test(to) ? formatPhone(to) : to).replaceAll(" ", "\u00a0")
