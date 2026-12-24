import { HereFor } from "@tact/api"
import { useState } from "react"
import { Pressable, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Drawing } from "../ui/Drawing.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { hereForDrawings } from "./drawings.ts"
import { StepScreen } from "./StepScreen.tsx"
import type { StepProps } from "./steps.ts"

export function HereForStep({ profile: { details }, progress, onBack, onDone }: StepProps) {
  const texts = useTexts()
  const [hereFor, setHereFor] = useState(details.hereFor)
  const { waiting, problem, ask } = useAsk()
  return (
    <StepScreen
      title={texts.hereFor.title}
      progress={progress}
      onBack={onBack}
      disabled={hereFor === null}
      waiting={waiting}
      problem={problem}
      onAction={() => ask(() => onDone({ hereFor }))}
    >
      <View accessibilityRole="radiogroup" style={{ marginTop: 20, marginHorizontal: -24 }}>
        {HereFor.literals.map((each) => (
          <Pressable
            key={each}
            accessibilityRole="radio"
            accessibilityState={{ checked: each === hereFor }}
            aria-checked={each === hereFor}
            onPress={() => setHereFor(each)}
            style={{
              minHeight: 76,
              paddingLeft: 24,
              paddingRight: 26,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              backgroundColor: each === hereFor ? colors.burgundy : "transparent",
            }}
          >
            <Text look="step" style={{ flex: 1, fontSize: 30 }}>
              {texts.hereFor.options[each]}
            </Text>
            <Drawing lines={hereForDrawings[each]} size={48} />
          </Pressable>
        ))}
      </View>
    </StepScreen>
  )
}
