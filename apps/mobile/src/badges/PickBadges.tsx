import { Badge, MAX_BADGES } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { QuestionScreen } from "../dates/QuestionScreen.tsx"
import { badgeStickers } from "../profile/stickers.ts"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import { Tiles } from "../ui/Tiles.tsx"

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
    <QuestionScreen onClose={() => onDone([])}>
      <View>
        <Text look="title" accessibilityRole="header">
          {texts.badges.title(name)}
        </Text>
        <Text look="lead" color="soft" style={{ marginTop: 12 }}>
          {texts.badges.hint}
        </Text>
        <Tiles
          columns={3}
          offered={Badge.literals}
          picked={picked}
          max={MAX_BADGES}
          stickers={badgeStickers}
          words={texts.badges.names}
          onPick={setPicked}
        />
      </View>
      <MainButton
        label={texts.badges.done}
        disabled={!connected && picked.length > 0}
        onPress={() => onDone(picked)}
      />
    </QuestionScreen>
  )
}
