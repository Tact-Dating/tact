import { CALM_TASTES, HOT_TASTES, type Taste } from "@tact/api"
import { useState } from "react"
import { useTexts } from "../texts/useTexts.ts"
import { SecondButton } from "../ui/Button.tsx"
import { Pebbles } from "../ui/Pebbles.tsx"
import { tasteDrawings } from "./drawings.ts"
import { StepScreen } from "./StepScreen.tsx"
import type { StepProps } from "./steps.ts"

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
      progress={progress}
      onBack={onBack}
      onDone={onDone}
      onTakenBack={onTakenBack}
      change={{ tastes }}
      above={
        <SecondButton
          label={hot ? texts.attracts.showCalm : texts.attracts.showHot}
          onPress={() => setHot(!hot)}
        />
      }
    >
      <Pebbles
        offered={offered}
        picked={tastes}
        drawings={tasteDrawings}
        words={texts.attracts.tastes}
        onPick={setTastes}
      />
    </StepScreen>
  )
}
