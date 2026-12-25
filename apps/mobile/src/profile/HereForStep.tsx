import type { HereFor } from "@tact/api"
import { useState } from "react"
import { useTexts } from "../texts/useTexts.ts"
import { Missing, useMissing } from "../ui/Missing.tsx"
import { Tiles } from "../ui/Tiles.tsx"
import { StepScreen } from "./StepScreen.tsx"
import type { StepProps } from "./steps.ts"
import { hereForStickers } from "./stickers.ts"

/** The order in which they are offered. */
const HERE_FOR: ReadonlyArray<HereFor> = [
  "longTerm",
  "date",
  "letsSee",
  "friends",
  "talking",
  "casual",
]

export function HereForStep({
  profile: { details },
  progress,
  onBack,
  onDone,
  onTakenBack,
}: StepProps) {
  const texts = useTexts()
  const [hereFor, setHereFor] = useState(details.hereFor)
  const { isReady, gapOf } = useMissing({ hereFor: hereFor === null ? texts.missing.one : null })
  return (
    <StepScreen
      title={texts.hereFor.title}
      text={texts.hereFor.text}
      progress={progress}
      onBack={onBack}
      onDone={onDone}
      onTakenBack={onTakenBack}
      change={{ hereFor }}
      isReady={isReady}
    >
      <Missing gap={gapOf("hereFor")}>
        <Tiles
          offered={HERE_FOR}
          picked={hereFor === null ? [] : [hereFor]}
          one
          stickers={hereForStickers}
          words={texts.hereFor.options}
          onPick={([picked]) => setHereFor(picked ?? null)}
        />
      </Missing>
    </StepScreen>
  )
}
