import { CALM_TASTES, HOT_TASTES, type Taste } from "@tact/api"
import { useState } from "react"
import { Pressable, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { SecondButton } from "../ui/Button.tsx"
import { Drawing } from "../ui/Drawing.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { tasteDrawings } from "./drawings.ts"
import { StepScreen } from "./StepScreen.tsx"
import type { StepProps } from "./steps.ts"

/** Like pebbles: no two next to each other have the same shape or height. */
const SHAPES = [
  [52, 42, 40, 46],
  [42, 50, 48, 40],
  [48, 42, 50, 38],
  [40, 52, 42, 50],
] as const
const LOWER = [0, 20, 6] as const

export function AttractsStep({ profile: { details }, progress, onBack, onDone }: StepProps) {
  const texts = useTexts()
  const [tastes, setTastes] = useState(details.tastes)
  const [hot, setHot] = useState(false)
  const { waiting, problem, ask } = useAsk()
  const offered: ReadonlyArray<Taste> = hot ? HOT_TASTES : CALM_TASTES

  return (
    <StepScreen
      title={texts.attracts.title}
      progress={progress}
      onBack={onBack}
      disabled={false}
      waiting={waiting}
      problem={problem}
      onAction={() => ask(() => onDone({ tastes }))}
      above={
        <SecondButton
          label={hot ? texts.attracts.showCalm : texts.attracts.showHot}
          onPress={() => setHot(!hot)}
        />
      }
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 14, marginTop: 22 }}>
        {offered.map((taste, at) => {
          const picked = tastes.includes(taste)
          const [topLeft, topRight, bottomRight, bottomLeft] = SHAPES[at % 4] ?? SHAPES[0]
          return (
            <Pressable
              key={taste}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: picked }}
              aria-checked={picked}
              onPress={() =>
                setTastes(picked ? tastes.filter((each) => each !== taste) : [...tastes, taste])
              }
              style={{
                width: "33.33%",
                alignItems: "center",
                gap: 9,
                paddingHorizontal: 2,
                marginTop: LOWER[at % 3] ?? 0,
              }}
            >
              <View
                style={{
                  width: 98,
                  height: 92,
                  alignItems: "center",
                  justifyContent: "center",
                  borderTopLeftRadius: topLeft,
                  borderTopRightRadius: topRight,
                  borderBottomRightRadius: bottomRight,
                  borderBottomLeftRadius: bottomLeft,
                  backgroundColor: picked ? colors.burgundy : colors.field,
                }}
              >
                <Drawing lines={tasteDrawings[taste]} size={58} />
              </View>
              <Text look="label" style={{ fontSize: 14, lineHeight: 18, textAlign: "center" }}>
                {texts.attracts.tastes[taste]}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </StepScreen>
  )
}
