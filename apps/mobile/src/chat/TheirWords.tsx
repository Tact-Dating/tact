import { withLinks } from "@tact/api"
import { useMemo } from "react"
import { Linking, Pressable, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { LinkIcon } from "../ui/icons.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { Bubble, bubble } from "./Bubble.tsx"

/** What the other person wrote. With a link in it, it is hidden until it is asked for. */
export function TheirWords({
  text,
  at,
  isOpen,
  onOpen,
}: {
  text: string
  /** When it was sent. */
  at: number
  /** They were told about the links, and wanted to see it. */
  isOpen: boolean
  onOpen: () => void
}) {
  const texts = useTexts().links
  const pieces = useMemo(() => withLinks(text), [text])
  if (pieces.every((piece) => typeof piece === "string")) {
    return <Bubble at={at}>{text}</Bubble>
  }
  if (!isOpen) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onOpen}
        style={({ pressed }) => [
          bubble(false),
          { flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <LinkIcon color={colors.pine} />
        <View style={{ flexShrink: 1 }}>
          <Text look="strong">{texts.hidden}</Text>
          <Text look="label" style={{ fontSize: 15, textDecorationLine: "underline" }}>
            {texts.open}
          </Text>
        </View>
      </Pressable>
    )
  }
  return (
    <Bubble at={at}>
      {pieces.map((piece, at) =>
        typeof piece === "string" ? (
          piece
        ) : (
          <Text
            // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of a message never change
            key={at}
            color={colors.pine}
            accessibilityRole="link"
            // Without an app for it, nothing happens.
            onPress={() => void Linking.openURL(piece.url).catch(() => {})}
            style={{ textDecorationLine: "underline" }}
          >
            {piece.text}
          </Text>
        ),
      )}
    </Bubble>
  )
}
