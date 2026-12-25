import { CODE_LENGTH } from "@tact/api"
import { type ComponentType, useState } from "react"
import { View } from "react-native"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Field } from "../ui/Field.tsx"
import { Missing, useMissing } from "../ui/Missing.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { useAsk } from "../useAsk.ts"
import { formatPhone } from "./phoneFormat.ts"

const FillInCode: ComponentType<{
  ending: string
  onCode: (code: string) => void
}> | null =
  __DEV__ || process.env.EXPO_PUBLIC_TEST_TOOLS === "yes"
    ? require("../dev/FillInCode.tsx").FillInCode
    : null

export function CodeStep({
  to,
  onBack,
  onAgain,
  onDone,
}: {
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
  const { blocked, note: needs } = useNeedsInternet()
  const [asksAgain, setAsksAgain] = useState(false)
  const { isReady, gapOf } = useMissing({
    code: code.length === CODE_LENGTH ? null : texts.missing.code,
  })
  const check = () => {
    if (!waiting && !blocked && isReady()) void ask(() => onDone(code))
  }
  return (
    <Screen onBack={onBack}>
      <View style={{ gap: 12 }}>
        <Text look="title" accessibilityRole="header">
          {texts.code.title}
        </Text>
        <Text look="lead" color="soft" style={{ marginBottom: 18 }}>
          {texts.code.sentTo(spaced(to))}
        </Text>
        <Missing gap={gapOf("code")} otherwise={<Problem text={problem} />}>
          <Field
            label={texts.code.label}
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
            onSubmitEditing={check}
            style={{
              letterSpacing: 9,
              fontVariant: ["lining-nums", "tabular-nums"],
            }}
          />
        </Missing>
        <LinkButton
          label={sentAgain ? texts.code.sentAgain : texts.code.again}
          disabled={waiting || blocked}
          onPress={() =>
            ask(async () => {
              setAsksAgain(true)
              const problem = await onAgain()
              setAsksAgain(false)
              setSentAgain(problem === null)
              if (problem === null) setCode("")
              return problem
            })
          }
          style={{ alignSelf: "flex-start", marginLeft: -8 }}
        />
      </View>
      <View style={{ gap: 12 }}>
        {FillInCode && <FillInCode ending={to.slice(-3)} onCode={setCode} />}
        {needs}
        <MainButton
          label={texts.common.continue}
          disabled={blocked}
          waiting={waiting && (asksAgain ? texts.loading.sendCode : texts.loading.code)}
          onPress={check}
        />
      </View>
    </Screen>
  )
}

/** Groups a whole number; a hidden one is grouped already. It never breaks in two lines. */
const spaced = (to: string) => (/^\+\d+$/.test(to) ? formatPhone(to) : to).replaceAll(" ", "\u00a0")
