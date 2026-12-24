import { NAME_LENGTH, type NameProblem, nameProblem } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import type { Texts } from "../texts/languages.ts"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Field } from "../ui/Field.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { madeUpName } from "./madeUpName.ts"

const words = (wrong: NameProblem, { name }: Texts) =>
  wrong === "length" ? name.length(NAME_LENGTH.min, NAME_LENGTH.max) : name[wrong]

export function NameStep({
  known,
  onDone,
}: {
  known: string | null
  onDone: (name: string) => Promise<string | null>
}) {
  const texts = useTexts()
  const language = useLanguage()
  const [typed, setTyped] = useState(known ?? "")
  const { waiting, problem, ask, forget } = useAsk()
  const name = typed.trim().replace(/\s+/g, " ")
  const wrong = nameProblem(name)
  // Nobody needs to hear that a name is too short while they start typing it.
  const note = wrong === null || wrong === "length" ? null : words(wrong, texts)
  const save = () => {
    if (wrong === null) void ask(() => onDone(name))
  }
  return (
    <Screen>
      <View style={{ gap: 10 }}>
        <Text look="title" accessibilityRole="header">
          {texts.name.title}
        </Text>
        <Text color={colors.quiet}>{texts.name.text}</Text>
        <Field
          accessibilityLabel={texts.name.title}
          value={typed}
          onChangeText={(next) => {
            setTyped(next)
            forget()
          }}
          maxLength={NAME_LENGTH.max}
          autoComplete="off"
          autoCorrect={false}
          autoCapitalize="words"
          placeholder={texts.name.placeholder}
          returnKeyType="done"
          onSubmitEditing={save}
          style={{ marginTop: 16 }}
        />
        <Problem text={note ?? problem} />
        <LinkButton
          label={texts.name.surprise}
          onPress={() => {
            setTyped(madeUpName(language, typed))
            forget()
          }}
          style={{ alignSelf: "flex-start", marginLeft: -4 }}
        />
      </View>
      <MainButton
        label={texts.common.continue}
        disabled={wrong !== null}
        waiting={waiting && texts.loading.saving}
        onPress={save}
      />
    </Screen>
  )
}
