import { CALM_TASTES, HOT_TASTES, type Taste } from "@tact/api"
import { useState } from "react"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton } from "../ui/Button.tsx"
import { Tiles } from "../ui/Tiles.tsx"
import { StepScreen } from "./StepScreen.tsx"
import type { StepProps } from "./steps.ts"
import { tasteStickers } from "./stickers.ts"

export function AttractsStep({
  profile: { details },
  progress,
  onBack,
  onDone,
  onTakenBack,
}: StepProps) {
  const texts = useTexts()
  const [tastes, setTastes] = useState(details.tastes)
  const [hot, setHot] = useState(false)
  const offered: ReadonlyArray<Taste> = hot ? HOT_TASTES : CALM_TASTES

  return (
    <StepScreen
      title={texts.attracts.title}
      text={texts.attracts.text}
      progress={progress}
      onBack={onBack}
      onDone={onDone}
      onTakenBack={onTakenBack}
      change={{ tastes }}
      above={
        <LinkButton
          label={hot ? texts.attracts.showCalm : texts.attracts.showHot}
          onPress={() => setHot(!hot)}
          style={{ alignSelf: "center" }}
        />
      }
    >
      <Tiles
        offered={offered}
        picked={tastes}
        stickers={tasteStickers}
        words={texts.attracts.tastes}
        onPick={setTastes}
      />
    </StepScreen>
  )
}
