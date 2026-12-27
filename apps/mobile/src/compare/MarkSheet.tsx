import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Text } from "../ui/Text.tsx"
import { Mark } from "./Mark.tsx"

/** What the mark on a profile means, and what it doesn't. */
export function MarkSheet({ count, onClose }: { count: number; onClose: () => void }) {
  const texts = useTexts()
  const { mark } = texts.compare
  return (
    <BottomSheet close={texts.links.close} onClose={onClose}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Mark size={56} />
        <Text look="step" accessibilityRole="header" style={{ flex: 1 }}>
          {mark.title(count)}
        </Text>
      </View>
      <Text style={{ marginTop: 8 }}>{mark.text(count)}</Text>
      <Text color="soft" style={{ marginBottom: 14 }}>
        {mark.care}
      </Text>
    </BottomSheet>
  )
}
