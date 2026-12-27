import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import { QuestionScreen } from "./QuestionScreen.tsx"

/** The last thing that Tact says before a date. */
export function BothHere({ onClose }: { onClose: () => void }) {
  const { dates } = useTexts()
  return (
    <QuestionScreen surface="brick" scene="cafe" topHeight={400} onClose={onClose}>
      <View>
        <Text look="huge" accessibilityRole="header">
          {dates.bothHere}
        </Text>
        <Text look="lead" color="soft" style={{ marginTop: 14 }}>
          {dates.enjoy}
        </Text>
      </View>
      <MainButton label={dates.willDo} onPress={onClose} />
    </QuestionScreen>
  )
}
