import { Badge, MAX_BADGES } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { QuestionScreen } from "../dates/QuestionScreen.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { Pebbles } from "../ui/Pebbles.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { badgeDrawings } from "./drawings.ts"

/** After a date that they liked. It is asked once, and picking nothing is fine. */
export function PickBadges({
  name,
  connected,
  onDone,
}: {
  name: string
  connected: boolean
  onDone: (badges: ReadonlyArray<Badge>) => void
}) {
  const texts = useTexts()
  const [picked, setPicked] = useState<ReadonlyArray<Badge>>([])
  return (
    <QuestionScreen
      background={colors.ground}
      onClose={() => onDone([])}
      top={
        <View style={{ marginTop: 10 }}>
          <Text look="title" accessibilityRole="header">
            {texts.badges.title(name)}
          </Text>
          <Text color={colors.soft} style={{ marginTop: 10 }}>
            {texts.badges.hint}
          </Text>
          <Pebbles
            offered={Badge.literals}
            picked={picked}
            max={MAX_BADGES}
            drawings={badgeDrawings}
            words={texts.badges.names}
            onPick={setPicked}
          />
        </View>
      }
    >
      <MainButton
        label={texts.badges.done}
        disabled={!connected && picked.length > 0}
        onPress={() => onDone(picked)}
      />
    </QuestionScreen>
  )
}
