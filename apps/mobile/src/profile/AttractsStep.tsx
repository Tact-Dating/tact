import { CALM_TASTES, HOT_TASTES, type Taste } from "@tact/api"
import { useState } from "react"
import { useTexts } from "../texts/useTexts.ts"
import { SecondButton } from "../ui/Button.tsx"
import { Pebbles } from "../ui/Pebbles.tsx"
import { useAsk } from "../useAsk.ts"
import { tasteDrawings } from "./drawings.ts"
import { StepScreen } from "./StepScreen.tsx"
import type { StepProps } from "./steps.ts"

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
