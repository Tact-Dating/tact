import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { SmallButton } from "../ui/Button.tsx"
import { Pin } from "../ui/icons.tsx"
import { Paper } from "../ui/Paper.tsx"
import { Text } from "../ui/Text.tsx"

/**
 * Lies on the first person and stays there when someone goes on. It has only one
 * button on purpose: Apple refuses a "Not now" in front of the phone's own question.
 */
export function LocationInvitation({ top, onContinue }: { top: number; onContinue: () => void }) {
  const texts = useTexts()
  return (
    <Paper
      surface="paper"
      seed={17}
      tilt={-0.6}
      style={{ position: "absolute", top, left: 16, right: 16, padding: 20, gap: 16 }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Pin />
        <View style={{ flex: 1, gap: 3 }}>
          <Text look="heading">{texts.location.title}</Text>
          <Text color="soft" style={{ fontSize: 15, lineHeight: 21 }}>
            {texts.location.text}
          </Text>
        </View>
      </View>
      <SmallButton label={texts.common.continue} onPress={onContinue} />
    </Paper>
  )
}
