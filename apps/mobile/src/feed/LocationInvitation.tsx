import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { Pin } from "../ui/icons.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/**
 * Lies on the first person and stays there when someone goes on. It has only one
 * button on purpose: Apple refuses a "Not now" in front of the phone's own question.
 */
export function LocationInvitation({ top, onContinue }: { top: number; onContinue: () => void }) {
  const texts = useTexts()
  return (
    <View
      style={{
        position: "absolute",
        top,
        left: 16,
        right: 16,
        padding: 20,
        gap: 18,
        borderRadius: 24,
        backgroundColor: colors.invitation,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Pin />
        <View style={{ flex: 1, gap: 3 }}>
          <Text look="strong" style={{ fontSize: 17 }}>
            {texts.location.title}
          </Text>
          <Text look="small" color={colors.soft}>
            {texts.location.text}
          </Text>
        </View>
      </View>
      <MainButton label={texts.common.continue} onPress={onContinue} style={{ minHeight: 48 }} />
    </View>
  )
}
