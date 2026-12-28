import { useAtom, useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react"
import { COMPARING_CONSENT, type FaceCheckResult, type MyProfile } from "@tact/api"
import { useCallback, useEffect } from "react"
import { View } from "react-native"
import { problemIn } from "../account/problems.ts"
import { FaceDrawing } from "../face/FaceDrawing.tsx"
import { Scan } from "../face/Scan.tsx"
import { ScanLayout } from "../face/ScanLayout.tsx"
import { TryAgain } from "../face/TryAgain.tsx"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { SecondButton } from "../ui/Button.tsx"
import { Paper } from "../ui/Paper.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Slides } from "../ui/Slides.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import {
  agreeAtom,
  comparisonAtom,
  loadAtom,
  lookAtom,
  lookedAtom,
  pickAtom,
  saveAgainAtom,
} from "./atoms.ts"
import type { Step } from "./comparison.ts"
import { Result } from "./Result.tsx"
import { WhichFace } from "./WhichFace.tsx"

const ORDER = ["consent", "which", "look", "result"] as const

/** What stands on one screen, with the same round window. */
const placeOf = ({ at }: Step) =>
  at === "consent" || at === "which" || at === "result" ? at : "look"

/** From the consent to the result. The phone compares, and the server hears only of matches. */
export function ComparePhotos({
  profile,
  onLeave,
  onPhotos,
}: {
  profile: MyProfile
  onLeave: () => void
  /** To pick another photo. */
  onPhotos: () => void
}) {
  const { step } = useAtomValue(comparisonAtom)
  const load = useAtomSet(loadAtom)
  const pick = useAtomSet(pickAtom)
  const look = useAtomSet(lookAtom)
  const looked = useAtomSet(lookedAtom)
  const saveAgain = useAtomSet(saveAgainAtom)

  // It goes on loading the photos after the consent is gone from the screen.
  useAtomMount(agreeAtom)

  // Whoever agreed before begins with this.
  const begins = step.at === "loading"
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the screen opens
  useEffect(() => {
    if (begins) load()
  }, [load])
  const onPassed = useCallback(
    ({ code }: FaceCheckResult) => {
      if (code !== undefined) looked(code)
    },
    [looked],
  )

  return (
    <Slides order={ORDER} at={placeOf(step)}>
      {step.at === "consent" ? (
        <Consent onLeave={onLeave} />
      ) : step.at === "which" ? (
        <WhichFace
          key={step.asked.id}
          {...step.asked}
          onPick={(face) => pick({ asked: step.asked, face })}
          onSkip={() => pick({ asked: step.asked, face: "skipped" })}
          onBack={onLeave}
        />
      ) : step.at === "result" ? (
        <Result profile={profile} onLeave={onLeave} onPhotos={onPhotos} />
      ) : step.at === "scan" ? (
        <Scan onPassed={onPassed} onPicture={look} onBack={onLeave} />
      ) : step.at === "trouble" ? (
        <Trouble what={step.trouble} onAgain={load} onLeave={onLeave} />
      ) : step.at === "notSaved" ? (
        <Trouble what="notSaved" onAgain={() => saveAgain(step)} onLeave={onLeave} />
      ) : (
        <Working />
      )}
    </Slides>
  )
}

const Working = () => (
  <ScanLayout title={useTexts().compare.working} hint=" " done={0}>
    <FaceDrawing />
  </ScanLayout>
)

function Trouble({
  what,
  onAgain,
  onLeave,
}: {
  what: "notLoaded" | "notSeen" | "expired" | "notSaved"
  onAgain: () => void
  onLeave: () => void
}) {
  const texts = useTexts()
  return (
    <ScanLayout
      {...texts.compare.troubles[what]}
      onBack={onLeave}
      done={0}
      footer={<TryAgain onPress={onAgain} />}
    >
      <FaceDrawing sad />
    </ScanLayout>
  )
}

function Consent({ onLeave }: { onLeave: () => void }) {
  const texts = useTexts()
  const language = useLanguage()
  const [agreed, agree] = useAtom(agreeAtom)
  const { blocked, note } = useNeedsInternet()
  // Both answers look the same, so that nobody is pushed to one of them.
  return (
    <Screen onBack={onLeave}>
      <View style={{ gap: 20, marginTop: 4 }}>
        <Text look="title" accessibilityRole="header">
          {texts.compare.title}
        </Text>
        <Paper surface="paper" seed={15} style={{ padding: 20, gap: 11 }}>
          {COMPARING_CONSENT.text[language].map((part) => (
            <Text key={part} style={{ fontSize: 15, lineHeight: 22 }}>
              {part}
            </Text>
          ))}
        </Paper>
      </View>
      <View style={{ gap: 14 }}>
        {note ?? <Problem text={problemIn(agreed, texts)} />}
        <View style={{ flexDirection: "row", gap: 12 }}>
          <SecondButton label={texts.compare.decline} onPress={onLeave} style={{ flex: 1 }} />
          <SecondButton
            label={texts.compare.agree}
            disabled={blocked}
            waiting={agreed.waiting && texts.loading.saving}
            onPress={() => agree(language)}
            style={{ flex: 1 }}
          />
        </View>
        <Text color="soft" style={{ textAlign: "center" }}>
          {texts.compare.next}
        </Text>
      </View>
    </Screen>
  )
}
