import { useAtomSet } from "@effect/atom-react"
import {
  type Decision,
  FaceCheckExpired,
  type FaceCheckResult,
  type Me,
  type FaceCheck as Standing,
} from "@tact/api"
import { Cause, Exit } from "effect"
import { type ReactNode, useCallback, useState } from "react"
import { View } from "react-native"
import { TactApi } from "../api.ts"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { AppealForm } from "../safety/AppealForm.tsx"
import { DecisionFacts } from "../safety/DecisionFacts.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink, LinkButton, MainButton } from "../ui/Button.tsx"
import { PhoneIcon, Shield } from "../ui/icons.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Slides } from "../ui/Slides.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { attest } from "./attest.ts"
import { FaceDrawing } from "./FaceDrawing.tsx"
import { FaceWindow, RING } from "./FaceWindow.tsx"
import { proveApp } from "./proveApp.ts"
import { Scan } from "./Scan.tsx"
import { ScanLayout } from "./ScanLayout.tsx"

const ORDER = ["intro", "appeal", "check"] as const

type Step =
  | { readonly at: "intro" | "appeal" | "scan" | "expired" }
  | { readonly at: "saving" | "notSaved"; readonly result: FaceCheckResult }
  | { readonly at: "done"; readonly me: Me }

/** Why there is a check, the check itself, and telling the server that it was passed. */
export function FaceCheck({
  standing,
  decision,
  onAppealed,
  onLater,
  onDone,
}: {
  standing: Standing
  /** Why a moderator wants a new one. */
  decision: Decision | null
  onAppealed: (me: Me) => void
  onLater: () => void
  onDone: (me: Me) => void
}) {
  const texts = useTexts()
  const [step, setStep] = useState<Step>({ at: "intro" })
  const pass = useAtomSet(TactApi.mutation("PassFaceCheck"), { mode: "promiseExit" })

  const save = useCallback(
    async (passed: FaceCheckResult) => {
      setStep({ at: "saving", result: passed })
      // Kept for another try, because Apple signs a code only once for each key.
      const result =
        passed.code === undefined || passed.proof?._tag === "AppAttest"
          ? passed
          : { ...passed, proof: await proveApp(passed.code, attest) }
      const exit = await pass({ payload: { result } })
      if (Exit.isSuccess(exit)) return setStep({ at: "done", me: exit.value })
      // Trying again with the same code would never work.
      setStep(
        Cause.squash(exit.cause) instanceof FaceCheckExpired
          ? { at: "expired" }
          : { at: "notSaved", result },
      )
    },
    [pass],
  )
  const internet = useNeedsInternet()
  const goBack = useCallback(() => setStep({ at: "intro" }), [])

  return (
    <>
      {/* The scan and what comes after it are one screen, with the same round window. */}
      <Slides order={ORDER} at={step.at === "intro" || step.at === "appeal" ? step.at : "check"}>
        {step.at === "intro" ? (
          <Intro
            again={standing.state === "neededAgain"}
            decision={decision}
            onAppeal={() => setStep({ at: "appeal" })}
            onLater={onLater}
            onStart={() => setStep({ at: "scan" })}
          />
        ) : step.at === "appeal" && decision !== null ? (
          <AppealForm
            id={decision.id}
            onClose={goBack}
            onSent={(me) => {
              onAppealed(me)
              goBack()
            }}
          />
        ) : step.at === "appeal" ? null : step.at === "scan" ? (
          <Scan onPassed={save} onBack={goBack} />
        ) : (
          <ScanLayout
            {...{
              saving: { title: texts.face.saving, hint: " " },
              notSaved: texts.face.notSaved,
              expired: texts.face.expired,
              done: texts.face.done,
            }[step.at]}
            done={step.at === "expired" ? 0 : RING}
            passed={step.at === "done"}
            footer={
              step.at === "done" ? (
                <MainButton label={texts.common.continue} onPress={() => onDone(step.me)} />
              ) : step.at === "expired" ? (
                <MainButton label={texts.common.tryAgain} onPress={() => setStep({ at: "scan" })} />
              ) : step.at === "notSaved" ? (
                <View style={{ gap: 14 }}>
                  {internet.note}
                  <MainButton
                    label={texts.common.tryAgain}
                    disabled={internet.blocked}
                    onPress={() => void save(step.result)}
                  />
                </View>
              ) : undefined
            }
          >
            {step.at === "expired" ? <FaceDrawing sad /> : <FaceDrawing move="smile" />}
          </ScanLayout>
        )}
      </Slides>
    </>
  )
}

function Intro({
  again,
  decision,
  onAppeal,
  onStart,
  onLater,
}: {
  again: boolean
  decision: Decision | null
  onAppeal: () => void
  onStart: () => void
  onLater: () => void
}) {
  const texts = useTexts()
  return (
    <Screen>
      <View style={{ gap: 12, marginTop: 4 }}>
        <Text look="title" accessibilityRole="header">
          {again ? texts.face.againTitle : texts.face.title}
        </Text>
        <Text look="lead" color="soft">
          {again ? texts.face.againWhy : texts.face.why}
        </Text>
        {again &&
          (decision === null ? (
            <Text color="soft">{texts.face.againMore}</Text>
          ) : (
            <View style={{ gap: 14, marginTop: 6 }}>
              <DecisionFacts decision={decision} />
              <Mistake appeal={decision.appeal} onAppeal={onAppeal} />
            </View>
          ))}
      </View>
      {!again && (
        <FaceWindow size={0.62} done={null}>
          <FaceDrawing />
        </FaceWindow>
      )}
      <View style={{ gap: 8 }}>
        <View style={{ gap: 10, marginBottom: 12 }}>
          <Point
            icon={<PhoneIcon color={colors.butter} />}
            text={again ? texts.face.onlyResult : texts.face.privacy}
          />
          {!again && <Point icon={<Shield color={colors.butter} />} text={texts.face.shows} />}
        </View>
        <MainButton label={texts.face.start} onPress={onStart} />
        <BottomLink label={texts.face.later} onPress={onLater} />
      </View>
    </Screen>
  )
}

const Point = ({ icon, text }: { icon: ReactNode; text: string }) => (
  <View style={{ flexDirection: "row", gap: 12 }}>
    {icon}
    <Text style={{ flex: 1 }}>{text}</Text>
  </View>
)

/** The way to another moderator, for someone who thinks that the check isn't needed. */
function Mistake({ appeal, onAppeal }: { appeal: Decision["appeal"]; onAppeal: () => void }) {
  const texts = useTexts()
  if (appeal === "waiting") return <Text color="soft">{texts.face.lookingAgain}</Text>
  if (appeal !== "possible") return null
  return (
    <View style={{ alignItems: "flex-start" }}>
      <Text look="label">{texts.face.mistake}</Text>
      <LinkButton label={texts.face.askModerator} onPress={onAppeal} style={{ marginLeft: -8 }} />
    </View>
  )
}
