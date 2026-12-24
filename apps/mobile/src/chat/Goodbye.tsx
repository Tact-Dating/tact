import { GoodbyeLine } from "@tact/api"
import { useState } from "react"
import { Pressable, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { Bubble } from "./Bubble.tsx"

/** Leaving with one line, so that nobody is left waiting. */
export function GoodbyeSheet({
  name,
  sending,
  onSend,
  onClose,
}: {
  name: string
  sending: boolean
  onSend: (line: GoodbyeLine) => void
  onClose: () => void
}) {
  const texts = useTexts()
  const [picked, setPicked] = useState<GoodbyeLine>("noMatch")
  return (
    <BottomSheet close={texts.goodbye.back} onClose={onClose}>
      <Text look="title" accessibilityRole="header">
        {texts.goodbye.title(name)}
      </Text>
      <Text color={colors.quiet}>{texts.goodbye.text}</Text>
      <View accessibilityRole="radiogroup" style={{ gap: 10, marginTop: 10, marginBottom: 14 }}>
        {GoodbyeLine.literals.map((line) => (
          <Pressable
            key={line}
            accessibilityRole="radio"
            accessibilityState={{ checked: picked === line }}
            aria-checked={picked === line}
            onPress={() => setPicked(line)}
            style={{
              minHeight: 58,
              paddingHorizontal: 20,
              paddingVertical: 8,
              justifyContent: "center",
              borderWidth: 1,
              borderRadius: 20,
              borderColor: picked === line ? colors.burgundyLine : colors.choiceLine,
              backgroundColor: picked === line ? colors.burgundy : colors.field,
            }}
          >
            <Text look="label">{texts.goodbye.lines[line]}</Text>
          </Pressable>
        ))}
      </View>
      <MainButton
        label={texts.goodbye.send}
        waiting={sending && texts.loading.sending}
        onPress={() => onSend(picked)}
      />
      <LinkButton label={texts.goodbye.back} onPress={onClose} style={{ alignSelf: "center" }} />
    </BottomSheet>
  )
}

/** The other person has left. Once this was on the screen, the chat is gone. */
export function SaidGoodbye({
  name,
  line,
  onClose,
}: {
  name: string
  line: GoodbyeLine
  onClose: () => void
}) {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "flex-end",
        paddingHorizontal: 24,
        paddingBottom: Math.max(insets.bottom + 8, 28),
      }}
    >
      <Text look="huge" accessibilityRole="header" style={{ marginBottom: 20 }}>
        {texts.goodbye.gotTitle(name)}
      </Text>
      <Bubble>{texts.goodbye.lines[line]}</Bubble>
      <Text color={colors.soft} style={{ marginTop: 14, marginBottom: 28 }}>
        {texts.goodbye.gotText}
      </Text>
      <MainButton label={texts.goodbye.toPeople} onPress={onClose} />
    </View>
  )
}
