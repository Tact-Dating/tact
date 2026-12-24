import { useAtomSet } from "@effect/atom-react"
import type { FaceCheckResult, Me, FaceCheck as Standing } from "@tact/api"
import { StatusBar } from "expo-status-bar"
import { useCallback, useState } from "react"
import { View } from "react-native"
import { TactApi } from "../api.ts"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Slides } from "../ui/Slides.tsx"
import { Text } from "../ui/Text.tsx"
import { night } from "../ui/theme.ts"
import { FaceDrawing } from "./FaceDrawing.tsx"
import { Scan } from "./Scan.tsx"
import { RING, ScanLayout } from "./ScanLayout.tsx"

const ORDER = ["intro", "check"] as const

type Step =
  | { readonly at: "intro" | "scan" }
  | { readonly at: "saving" | "notSaved"; readonly result: FaceCheckResult }
  | { readonly at: "done"; readonly me: Me }

/** Why there is a check, the check itself, and telling the server that it was passed. */
export function FaceCheck({
  standing,
  onLater,
  onDone,
}: {
  standing: Standing
  onLater: () => void
  onDone: (me: Me) => void
}) {
  const texts = useTexts()
  const [step, setStep] = useState<Step>({ at: "intro" })
  const pass = useAtomSet(TactApi.mutation("PassFaceCheck"), { mode: "promiseExit" })

  const save = useCallback(
    async (result: FaceCheckResult) => {
      setStep({ at: "saving", result })
      const exit = await pass({ payload: { result } })
      setStep(exit._tag === "Success" ? { at: "done", me: exit.value } : { at: "notSaved", result })
    },
    [pass],
  )
  const goBack = useCallback(() => setStep({ at: "intro" }), [])

  return (
    <>
      <StatusBar style="light" />
      {/* The scan and what comes after it are one screen, with the same round window. */}
      <Slides order={ORDER} at={step.at === "intro" ? "intro" : "check"}>
        {step.at === "intro" ? (
          <Intro
            again={standing.state === "neededAgain"}
            onLater={onLater}
            onStart={() => setStep({ at: "scan" })}
          />
        ) : step.at === "scan" ? (
          <Scan onPassed={save} onBack={goBack} />
        ) : (
          <ScanLayout
            {...{
              saving: { title: texts.face.saving, hint: " " },
              notSaved: texts.face.notSaved,
              done: texts.face.done,
            }[step.at]}
            done={RING}
            passed={step.at === "done"}
            footer={
              step.at === "done" ? (
                <MainButton
                  label={texts.common.continue}
                  on="dark"
                  onPress={() => onDone(step.me)}
                />
              ) : step.at === "notSaved" ? (
                <MainButton
                  label={texts.common.tryAgain}
                  on="dark"
                  onPress={() => void save(step.result)}
                />
              ) : undefined
            }
          >
            <FaceDrawing move="smile" />
          </ScanLayout>
        )}
      </Slides>
    </>
  )
}

function Intro({
  again,
  onStart,
  onLater,
}: {
  again: boolean
  onStart: () => void
  onLater: () => void
}) {
  const texts = useTexts()
  return (
    <Screen on="dark">
      <View style={{ gap: 16 }}>
        <Text look="big" color={night.text} accessibilityRole="header">
          {again ? texts.face.againTitle : texts.face.title}
        </Text>
        <Text look="lead" color={night.soft}>
          {again ? texts.face.againWhy : texts.face.why}
        </Text>
        <Text color={night.quiet}>{again ? texts.face.againMore : texts.face.more}</Text>
        <Text look="small" color={night.quiet}>
          {texts.face.privacy}
        </Text>
      </View>
      <View style={{ gap: 12 }}>
        <MainButton label={texts.face.start} on="dark" onPress={onStart} />
        <LinkButton
          label={texts.face.later}
          on="dark"
          onPress={onLater}
          style={{ alignSelf: "center" }}
        />
      </View>
    </Screen>
  )
}
