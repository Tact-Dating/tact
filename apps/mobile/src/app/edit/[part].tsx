import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import { AsyncResult } from "effect/reactivity"
import { Redirect, useLocalSearchParams, useRouter } from "expo-router"
import { useState } from "react"
import { profileAtom } from "../../api.ts"
import { BadgesPart } from "../../badges/BadgesPart.tsx"
import { AttractsStep } from "../../profile/AttractsStep.tsx"
import { BasicsStep } from "../../profile/BasicsStep.tsx"
import { HereForStep } from "../../profile/HereForStep.tsx"
import { LineStep } from "../../profile/LineStep.tsx"
import { NotLoaded } from "../../profile/NotLoaded.tsx"
import { PhotosStep } from "../../profile/PhotosStep.tsx"
import type { StepProps } from "../../profile/steps.ts"
import { useChangeProfile } from "../../profile/useProfile.ts"
import { WhoPart } from "../../profile/WhoPart.tsx"
import { useTexts } from "../../texts/useTexts.ts"

const parts = {
  photos: PhotosStep,
  line: LineStep,
  attracts: AttractsStep,
  badges: BadgesPart,
  hereFor: HereForStep,
  basics: BasicsStep,
  who: WhoPart,
}

/** One part of the own profile, on the same screen as in sign-up. Every change saves itself. */
export default function EditPart() {
  const router = useRouter()
  const { part } = useLocalSearchParams<{ part: keyof typeof parts }>()
  const result = useAtomValue(profileAtom)
  const refresh = useAtomRefresh(profileAtom)
  const changeProfile = useChangeProfile()
  const texts = useTexts()
  const [round, setRound] = useState(0)
  const back = () => (router.canGoBack() ? router.back() : router.replace("/edit"))
  if (!Object.hasOwn(parts, part)) return <Redirect href="/edit" />
  if (!AsyncResult.isSuccess(result)) {
    return <NotLoaded failed={AsyncResult.isFailure(result)} onBack={back} onAgain={refresh} />
  }
  const onDone: StepProps["onDone"] = async (change) =>
    (await changeProfile(change)) ? null : texts.problems.notSaved
  const Part = parts[part]
  return (
    <Part
      key={round}
      profile={result.value}
      onBack={back}
      onDone={onDone}
      onTakenBack={() => setRound(round + 1)}
    />
  )
}
