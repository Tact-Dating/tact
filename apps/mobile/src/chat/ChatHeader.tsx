import type { ReactNode } from "react"
import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { BackButton } from "../ui/icons.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** Who someone is talking to, at the top of a chat. */
export function ChatHeader({
  picture,
  name,
  line,
  end,
  onBack,
}: {
  picture: ReactNode
  name: string
  line: string
  end?: ReactNode
  onBack: () => void
}) {
  const texts = useTexts()
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 8,
        paddingHorizontal: 24,
        gap: 12,
      }}
    >
      <BackButton label={texts.chat.back} onPress={onBack} />
      {picture}
      <View style={{ flex: 1 }}>
        <Text look="strong" accessibilityRole="header" numberOfLines={1}>
          {name}
        </Text>
        <Text look="small" color={colors.quiet}>
          {line}
        </Text>
      </View>
      {end}
    </View>
  )
}
