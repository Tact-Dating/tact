import { View } from "react-native"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** The words on a video. Screen readers skip them, because they come and go too fast. */
export function CaptionText({ text }: { text: string | null }) {
  if (text === null) return null
  return (
    <View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        alignSelf: "center",
        marginBottom: 12,
        paddingVertical: 6,
        paddingHorizontal: 14,
        borderRadius: 4,
        backgroundColor: colors.paper,
        pointerEvents: "none",
      }}
    >
      <Text look="lead" color={colors.ink} style={{ textAlign: "center" }}>
        {text}
      </Text>
    </View>
  )
}
