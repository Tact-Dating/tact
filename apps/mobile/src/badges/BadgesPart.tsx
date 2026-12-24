import { useState } from "react"
import { StepScreen } from "../profile/StepScreen.tsx"
import type { StepProps } from "../profile/steps.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Pebbles } from "../ui/Pebbles.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { badgeDrawings } from "./drawings.ts"

/** The own badges. Those that are not picked stay hidden from others. */
export function BadgesPart({
  profile: { details, badges },
  onBack,
  onDone,
  onTakenBack,
}: StepProps) {
  const texts = useTexts()
  const [shown, setShown] = useState(
    badges.filter((badge) => !details.hiddenBadges.includes(badge)),
  )
  return (
    <StepScreen
      title={texts.badges.yours}
      onBack={onBack}
      onDone={onDone}
      onTakenBack={onTakenBack}
      change={{ hiddenBadges: badges.filter((badge) => !shown.includes(badge)) }}
    >
      <Text color={colors.soft} style={{ marginTop: 10 }}>
        {texts.badges.yoursHint}
      </Text>
      <Pebbles
        offered={badges}
        picked={shown}
        drawings={badgeDrawings}
        words={texts.badges.names}
        onPick={(next) => setShown([...next])}
      />
    </StepScreen>
  )
}
