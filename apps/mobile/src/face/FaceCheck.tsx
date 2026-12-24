import { useAtomSet } from "@effect/atom-react"
import type { Decision, FaceCheckResult, Me, FaceCheck as Standing } from "@tact/api"
import { useCallback, useState } from "react"
import { View } from "react-native"
import { TactApi } from "../api.ts"
import { AppealForm } from "../safety/AppealForm.tsx"
import { DecisionFacts } from "../safety/DecisionFacts.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Shield } from "../ui/icons.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Slides } from "../ui/Slides.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { FaceDrawing } from "./FaceDrawing.tsx"
import { FaceWindow, RING } from "./FaceWindow.tsx"
import { Scan } from "./Scan.tsx"
import { ScanLayout } from "./ScanLayout.tsx"

const ORDER = ["intro", "appeal", "check"] as const

type Step =
  | { readonly at: "intro" | "appeal" | "scan" }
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
              done: texts.face.done,
            }[step.at]}
            done={RING}
            passed={step.at === "done"}
            footer={
              step.at === "done" ? (
                <MainButton label={texts.common.continue} onPress={() => onDone(step.me)} />
              ) : step.at === "notSaved" ? (
                <MainButton label={texts.common.tryAgain} onPress={() => void save(step.result)} />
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
      {again ? (
        <View style={{ gap: 14, marginTop: 14 }}>
          <Text look="huge" accessibilityRole="header">
            {texts.face.againTitle}
          </Text>
          <Text look="lead" color={colors.soft}>
            {texts.face.againWhy}
          </Text>
          {decision === null ? (
            <Text color={colors.quiet}>{texts.face.againMore}</Text>
          ) : (
            <>
              <DecisionFacts decision={decision} />
              <Mistake appeal={decision.appeal} onAppeal={onAppeal} />
            </>
          )}
        </View>
      ) : (
        <>
          <View style={{ gap: 8 }}>
            <Text look="title" accessibilityRole="header" style={{ textAlign: "center" }}>
              {texts.face.title}
            </Text>
            <Text color={colors.quiet} style={{ textAlign: "center" }}>
              {texts.face.why}
            </Text>
          </View>
          <FaceWindow done={null}>
            <FaceDrawing />
          </FaceWindow>
        </>
      )}
      <View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: again ? "flex-start" : "center",
            gap: 10,
            marginBottom: 20,
          }}
        >
          <Shield />
          <Text look="small" color={colors.soft} style={{ flexShrink: 1 }}>
            {texts.face.privacy}
          </Text>
        </View>
        <MainButton label={texts.face.start} onPress={onStart} />
        <LinkButton
          label={texts.face.later}
          onPress={onLater}
          style={{ alignSelf: "center", marginTop: 4, marginBottom: -8 }}
        />
      </View>
    </Screen>
  )
}

/** The way to another moderator, for someone who thinks that the check isn't needed. */
function Mistake({ appeal, onAppeal }: { appeal: Decision["appeal"]; onAppeal: () => void }) {
  const texts = useTexts()
  if (appeal === "waiting") return <Text color={colors.soft}>{texts.face.lookingAgain}</Text>
  if (appeal !== "possible") return null
  return (
    <View style={{ alignItems: "flex-start" }}>
      <Text look="label">{texts.face.mistake}</Text>
      <LinkButton
        underlined
        label={texts.face.askModerator}
        onPress={onAppeal}
        style={{ marginLeft: -8 }}
      />
    </View>
  )
}
