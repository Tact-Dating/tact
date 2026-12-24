import { useState } from "react"
import { StepScreen } from "../profile/StepScreen.tsx"
import type { StepProps } from "../profile/steps.ts"
import { badgeStickers } from "../profile/stickers.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Text } from "../ui/Text.tsx"
import { Tiles } from "../ui/Tiles.tsx"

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
      <Text look="lead" color="soft" style={{ marginTop: 12 }}>
        {texts.badges.yoursHint}
      </Text>
      <Tiles
        columns={3}
        offered={badges}
        picked={shown}
        stickers={badgeStickers}
        words={texts.badges.names}
        onPick={(next) => setShown([...next])}
      />
    </StepScreen>
  )
}
