import { DAY_TASTES, NIGHT_TASTES } from "@tact/api"
import { useState } from "react"
import { useWindowDimensions, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Text } from "../ui/Text.tsx"
import { Tiles } from "../ui/Tiles.tsx"
import { StepScreen } from "./StepScreen.tsx"
import type { StepProps } from "./steps.ts"
import { tasteStickers } from "./stickers.ts"

/** Three words next to each other would be too small to read there. */
const NARROW = 350

export function AttractsStep({
  profile: { details },
  progress,
  onBack,
  onDone,
  onTakenBack,
}: StepProps) {
  const texts = useTexts()
  const [tastes, setTastes] = useState(details.tastes)
  const isNarrow = useWindowDimensions().width < NARROW
  const groups = [
    [texts.attracts.byDay, DAY_TASTES],
    [texts.attracts.afterDark, NIGHT_TASTES],
  ] as const

  return (
    <StepScreen
      long
      title={texts.attracts.title}
      text={texts.attracts.text}
      progress={progress}
      onBack={onBack}
      onDone={onDone}
      onTakenBack={onTakenBack}
      change={{ tastes }}
    >
      {groups.map(([name, offered]) => (
        <View key={name} style={{ marginTop: 26 }}>
          <Text look="heading" accessibilityRole="header">
            {name}
          </Text>
          <Tiles
            offered={offered}
            picked={tastes}
            columns={isNarrow ? 2 : 3}
            stickers={tasteStickers}
            words={texts.attracts.tastes}
            onPick={setTastes}
            style={{ marginTop: 14 }}
          />
        </View>
      ))}
    </StepScreen>
  )
}
