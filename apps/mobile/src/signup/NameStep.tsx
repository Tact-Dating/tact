import { NAME_LENGTH, type NameProblem, nameProblem } from "@tact/api"
import { useState } from "react"
import { Pressable, TextInput, useWindowDimensions, View } from "react-native"
import type { Texts } from "../texts/languages.ts"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors, fonts, night } from "../ui/theme.ts"
import { titleFont } from "../ui/titleFont.ts"
import { useAsk } from "../useAsk.ts"
import { madeUpName } from "./madeUpName.ts"

const words = (wrong: NameProblem, { name }: Texts) =>
  wrong === "length" ? name.length(NAME_LENGTH.min, NAME_LENGTH.max) : name[wrong]

/** The largest size at which the name fits, in a few steps so it rarely jumps while typing. */
const nameSize = (name: string, room: number) =>
  [46, 34, 28].find((size) => name.length * size * 0.62 <= room) ?? 21

export function NameStep({
  known,
  onDone,
}: {
  known: string | null
  onDone: (name: string) => Promise<string | null>
}) {
  const texts = useTexts()
  const language = useLanguage()
  const { width } = useWindowDimensions()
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
    <Screen on="dark">
      <Text look="sheet" color={night.text} accessibilityRole="header" style={{ fontSize: 32 }}>
        {texts.name.title}
      </Text>
      <View style={{ gap: 20, alignItems: "flex-start" }}>
        <TextInput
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
          placeholderTextColor={night.tileLine}
          returnKeyType="done"
          onSubmitEditing={save}
          style={{
            width: "100%",
            height: 76,
            padding: 0,
            borderBottomWidth: 2,
            borderColor: colors.sun,
            color: colors.sun,
            fontFamily: titleFont(typed || texts.name.placeholder, language),
            // Long names have to fit too.
            fontSize: nameSize(typed, Math.min(width, 480) - 52),
            letterSpacing: -0.8,
          }}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setTyped(madeUpName(language, typed))
            forget()
          }}
          style={({ pressed }) => ({
            minHeight: 44,
            paddingHorizontal: 14,
            justifyContent: "center",
            borderWidth: 1.5,
            borderColor: night.text,
            borderRadius: 22,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Text color={night.text} style={{ fontFamily: fonts.strong, fontSize: 15 }}>
            {texts.name.surprise}
          </Text>
        </Pressable>
        <Text color={night.quiet}>{texts.name.text}</Text>
        <Problem dark text={note ?? problem} />
      </View>
      <MainButton
        label={texts.common.continue}
        on="dark"
        disabled={wrong !== null || waiting}
        onPress={save}
      />
    </Screen>
  )
}
