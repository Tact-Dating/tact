import { View, type ViewStyle } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { On } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** One more, and they can't plan new dates for a week. */
export const CancelWarning = ({ style }: { style?: ViewStyle }) => {
  const texts = useTexts()
  return (
    <On surface="butter">
      <View style={[{ backgroundColor: colors.butter, borderRadius: 16, padding: 16 }, style]}>
        <Text style={{ fontSize: 15, lineHeight: 22 }}>{texts.missed.cancelling.warning}</Text>
      </View>
    </On>
  )
}
