import { useAtomValue } from "@effect/atom-react"
import { madeUpName, NAME_LENGTH, type NameProblem, nameProblem } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { useNeedsInternet } from "../offline/Notes.tsx"
import type { Texts } from "../texts/languages.ts"
import { useLanguage, useShownName, useTexts } from "../texts/useTexts.ts"
import { Choice, MainButton } from "../ui/Button.tsx"
import { Field } from "../ui/Field.tsx"
import { Missing, useMissing } from "../ui/Missing.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { useAsk } from "../useAsk.ts"
import { wordListsAtom } from "../wordLists.ts"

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
  const shown = useShownName()
  const language = useLanguage()
  const [typed, setTyped] = useState(shown(known ?? ""))
  const { waiting, problem, ask, forget } = useAsk()
  const { blocked, note: needs } = useNeedsInternet()
  const name = typed.trim().replace(/\s+/g, " ")
  const lists = useAtomValue(wordListsAtom)
  const wrong = nameProblem(name, lists)
  // Nobody needs to hear that a name is too short while they start typing it.
  const note = wrong === null || wrong === "length" ? null : words(wrong, texts)
  const { isReady, gapOf } = useMissing({ name: wrong && words(wrong, texts) })
  const save = () => {
    if (!blocked && isReady()) void ask(() => onDone(name))
  }
  return (
    <Screen surface="hill" scene="lantern" topHeight={300}>
      <View style={{ gap: 12 }}>
        <Text look="title" accessibilityRole="header">
          {texts.name.title}
        </Text>
        <Text look="lead" color="soft" style={{ marginBottom: 16 }}>
          {texts.name.text}
        </Text>
        <Missing gap={gapOf("name")} otherwise={<Problem text={note ?? problem} />}>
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
          />
        </Missing>
        <View style={{ alignItems: "flex-start" }}>
          <Choice
            label={texts.name.surprise}
            picked={false}
            onPress={() => {
              setTyped(madeUpName(language, typed))
              forget()
            }}
          />
        </View>
      </View>
      <View style={{ gap: 14 }}>
        {needs}
        <MainButton
          label={texts.common.continue}
          disabled={blocked}
          waiting={waiting && texts.loading.saving}
          onPress={save}
        />
      </View>
    </Screen>
  )
}
