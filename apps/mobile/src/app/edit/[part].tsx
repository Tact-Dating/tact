import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import { AsyncResult } from "effect/reactivity"
import { Redirect, useLocalSearchParams, useRouter } from "expo-router"
import { profileAtom } from "../../api.ts"
import { AttractsStep } from "../../profile/AttractsStep.tsx"
import { BasicsStep } from "../../profile/BasicsStep.tsx"
import { HereForStep } from "../../profile/HereForStep.tsx"
import { LineStep } from "../../profile/LineStep.tsx"
import { NotLoaded } from "../../profile/NotLoaded.tsx"
import { PhotosStep } from "../../profile/PhotosStep.tsx"
import type { StepProps } from "../../profile/steps.ts"
import { useSaveProfile } from "../../profile/useProfile.ts"
import { WhoPart } from "../../profile/WhoPart.tsx"

const parts = {
  photos: PhotosStep,
  line: LineStep,
  attracts: AttractsStep,
  hereFor: HereForStep,
  basics: BasicsStep,
  who: WhoPart,
}

/** One part of the own profile, on the same screen as in sign-up. */
export default function EditPart() {
  const router = useRouter()
  const { part } = useLocalSearchParams<{ part: keyof typeof parts }>()
  const result = useAtomValue(profileAtom)
  const refresh = useAtomRefresh(profileAtom)
  const save = useSaveProfile()
  const back = () => (router.canGoBack() ? router.back() : router.replace("/edit"))
  if (!Object.hasOwn(parts, part)) return <Redirect href="/edit" />
  if (!AsyncResult.isSuccess(result)) {
    return <NotLoaded failed={AsyncResult.isFailure(result)} onBack={back} onAgain={refresh} />
  }
  const onDone: StepProps["onDone"] = async (change) => {
    const problem = Object.keys(change).length === 0 ? null : await save(change)
    if (problem === null) back()
    return problem
  }
  const Part = parts[part]
  return <Part profile={result.value} onBack={back} onDone={onDone} />
}
