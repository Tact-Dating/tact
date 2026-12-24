import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import type { Me, ProfileChange } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { useContext, useState } from "react"
import { View } from "react-native"
import { problemOf } from "../account/problems.ts"
import { profileAtom, TactApi } from "../api.ts"
import { useTexts } from "../texts/useTexts.ts"
import { ScreenCorner } from "../ui/Screen.tsx"
import { Slides } from "../ui/Slides.tsx"
import { useBack } from "../useBack.ts"
import { AttractsStep } from "./AttractsStep.tsx"
import { BasicsStep } from "./BasicsStep.tsx"
import { HereForStep } from "./HereForStep.tsx"
import { LineStep } from "./LineStep.tsx"
import { NotLoaded } from "./NotLoaded.tsx"
import { PhotosStep } from "./PhotosStep.tsx"
import { useSaveProfile } from "./useProfile.ts"

const STEPS = ["photos", "line", "attracts", "hereFor", "basics"] as const

/** The profile, step by step, right after sign-up. Every step is saved on its own. */
export function ProfileSetup({ onDone }: { onDone: (me: Me) => void }) {
  const texts = useTexts()
  const [at, setAt] = useState(0)
  const profile = useAtomValue(profileAtom)
  const refresh = useAtomRefresh(profileAtom)
  const save = useSaveProfile()
  const finish = useAtomSet(TactApi.mutation("FinishProfile"), { mode: "promiseExit" })
  // The dots stand where the way to delete the account was, so that moves to the bottom.
  const corner = useContext(ScreenCorner)
  const goBack = at === 0 ? undefined : () => setAt(at - 1)
  useBack(goBack)

  if (!AsyncResult.isSuccess(profile)) {
    return <NotLoaded failed={AsyncResult.isFailure(profile)} onAgain={refresh} />
  }

  const step = STEPS[at] ?? "photos"
  const goOn = async (change: ProfileChange) => {
    const problem = Object.keys(change).length === 0 ? null : await save(change)
    if (problem !== null) return problem
    if (at < STEPS.length - 1) {
      setAt(at + 1)
      return null
    }
    const exit = await finish({ payload: undefined })
    if (exit._tag === "Success") onDone(exit.value)
    return problemOf(exit, texts)
  }
  const props = {
    profile: profile.value,
    progress: { step: at + 1, all: STEPS.length },
    onDone: goOn,
    ...(goBack && { onBack: goBack }),
  }
  return (
    <ScreenCorner value={null}>
      <Slides order={STEPS} at={step}>
        {step === "photos" ? (
          <PhotosStep {...props} below={<View style={{ alignItems: "center" }}>{corner}</View>} />
        ) : step === "line" ? (
          <LineStep {...props} />
        ) : step === "attracts" ? (
          <AttractsStep {...props} />
        ) : step === "hereFor" ? (
          <HereForStep {...props} />
        ) : (
          <BasicsStep {...props} />
        )}
      </Slides>
    </ScreenCorner>
  )
}
