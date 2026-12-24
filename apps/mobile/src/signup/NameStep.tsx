import { NAME_LENGTH, type NameProblem, nameProblem } from "@tact/api"
import { useState } from "react"
import { Pressable, TextInput, View } from "react-native"
import { MainButton } from "../ui/Button.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors, fonts, night } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { madeUpName } from "./madeUpNames.ts"

const words: Record<NameProblem, string> = {
  length: `Use ${NAME_LENGTH.min} to ${NAME_LENGTH.max} characters.`,
  contact: "Leave out numbers, links and other apps. You can share them in a chat.",
  staff: "This name sounds like someone who works at Tact. Pick another one.",
}

export function NameStep({
  known,
  onDone,
}: {
  known: string | null
  onDone: (name: string) => Promise<string | null>
}) {
  const [typed, setTyped] = useState(known ?? "")
  const { waiting, problem, ask, forget } = useAsk()
  const name = typed.trim().replace(/\s+/g, " ")
  const wrong = nameProblem(name)
  // Nobody needs to hear that a name is too short while they start typing it.
  const note = wrong === null || wrong === "length" ? null : words[wrong]
  const save = () => {
    if (wrong === null) void ask(() => onDone(name))
  }
  return (
    <Screen on="dark">
      <Text look="sheet" color={night.text} accessibilityRole="header" style={{ fontSize: 32 }}>
        What should we call you?
      </Text>
      <View style={{ gap: 20, alignItems: "flex-start" }}>
        <TextInput
          accessibilityLabel="What should we call you?"
          value={typed}
          onChangeText={(next) => {
            setTyped(next)
            forget()
          }}
          maxLength={NAME_LENGTH.max}
          autoComplete="off"
          autoCorrect={false}
          autoCapitalize="words"
          placeholder="Your name"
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
            fontFamily: fonts.title,
            // Long names have to fit too.
            fontSize: typed.length > 14 ? 34 : 46,
            letterSpacing: -0.8,
          }}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setTyped(madeUpName(typed))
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
            Surprise me
          </Text>
        </Pressable>
        <Text color={night.quiet}>
          Your real name or any other. The feed never shows it, only your chats do.
        </Text>
        <Problem dark text={note ?? problem} />
      </View>
      <MainButton label="Continue" on="dark" disabled={wrong !== null || waiting} onPress={save} />
    </Screen>
  )
}
