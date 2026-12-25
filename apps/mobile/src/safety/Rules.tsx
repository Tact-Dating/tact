import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Text } from "../ui/Text.tsx"

/** What nobody may do here, in short. The terms say the same with more words. */
export function Rules({ onClose }: { onClose: () => void }) {
  const { rules } = useTexts()
  return (
    <SettingsScreen title={rules.title} onBack={onClose}>
      <View style={{ gap: 28 }}>
        <Text look="lead" color="soft">
          {rules.short}
        </Text>
        {rules.parts.map(({ title, lines }) => (
          <View key={title} style={{ gap: 10 }}>
            <Text look="heading" accessibilityRole="header">
              {title}
            </Text>
            {lines.map((line) => (
              <Text key={line}>{line}</Text>
            ))}
          </View>
        ))}
      </View>
    </SettingsScreen>
  )
}
