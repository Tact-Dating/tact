import type { FaceCheckResult } from "@tact/api"
import { isRunningInExpoGo } from "expo"
import type { ComponentType } from "react"
import { useCallback, useEffect, useState } from "react"
import { Linking, Platform } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { useBack } from "../useBack.ts"
import { useOnReturn } from "../useOnReturn.ts"
import type { CameraTrouble, FaceSourceProps } from "./FaceCamera.tsx"
import { FaceDrawing } from "./FaceDrawing.tsx"
import { begin, type Check, isInPlace, type Look, pickMoves, see, wait } from "./moves.ts"
import { ScanLayout } from "./ScanLayout.tsx"

// Browsers and Expo Go don't have the camera part. Loading it there would crash.
const FaceCamera: ComponentType<FaceSourceProps> | null =
  Platform.OS === "web" || isRunningInExpoGo() ? null : require("./FaceCamera.tsx").FaceCamera

const TestFace: ComponentType<{ check: Check | null; onLook: (look: Look) => void }> | null =
  __DEV__ && FaceCamera === null ? require("../dev/TestFace.tsx").TestFace : null

/**
 * Our own check. The rest of the app only knows that it ends with a result, so a
 * provider's check can take its place here.
 */
export function Scan({
  onPassed,
  onBack,
}: {
  onPassed: (result: FaceCheckResult) => void
  onBack: () => void
}) {
  const texts = useTexts()
  const [check, setCheck] = useState<Check | null>(null)
  const [trouble, setTrouble] = useState<CameraTrouble | null>(null)
  // Stays on for another try.
  const [light, setLight] = useState(false)
  useBack(onBack)

  const running = check !== null && check.step !== "passed" && check.step !== "failed"
  const [inPlace, setInPlace] = useState(false)
  // There it decides whether the check goes on, so the outline has to agree with it.
  const strict = check?.step === "closer"
  const onLook = useCallback(
    (look: Look) => {
      const now = Date.now()
      setCheck((check) => check && see(check, look, now))
      setInPlace((was) => isInPlace(look, was && !strict))
    },
    [strict],
  )
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => {
      const now = Date.now()
      setCheck((check) => check && wait(check, now))
    }, 500)
    return () => clearInterval(timer)
  }, [running])

  // The camera was off while they were away, which is not their fault.
  useOnReturn(
    useCallback(() => {
      setCheck(null)
      setInPlace(false)
    }, []),
  )

  const passed = check?.step === "passed"
  useEffect(() => {
    if (passed) onPassed({ _tag: "OnPhone" })
  }, [passed, onPassed])

  const start = () => setCheck(begin(pickMoves(), Date.now()))
  const move = check?.step === "moving" ? check.moves[check.done] : undefined

  if (trouble !== null) {
    const notAllowed = trouble === "notAllowed"
    return (
      <ScanLayout
        {...(notAllowed ? texts.face.noCamera : texts.face.brokenCamera)}
        onBack={onBack}
        done={0}
        footer={
          <MainButton
            label={notAllowed ? texts.face.openSettings : texts.common.tryAgain}
            onPress={() => {
              if (notAllowed) void Linking.openSettings()
              else setTrouble(null)
            }}
          />
        }
      >
        <FaceDrawing sad />
        {/* Keeps looking whether the camera is allowed by now. */}
        {notAllowed && FaceCamera && <FaceCamera onLook={onLook} onTrouble={setTrouble} />}
      </ScanLayout>
    )
  }

  if (check?.step === "failed") {
    return (
      <ScanLayout
        {...texts.face.failures[check.failure ?? "notSeen"]}
        onBack={onBack}
        done={0}
        light={light}
        onLight={setLight}
        footer={<MainButton label={texts.common.tryAgain} onPress={() => setCheck(null)} />}
      >
        <FaceDrawing sad />
      </ScanLayout>
    )
  }

  const tooClose = check?.tooClose === true
  const words =
    // Without a face, "closer" would be the wrong way for someone who is too close.
    check === null || (check.step === "closer" && check.lost && !tooClose)
      ? texts.face.fit
      : tooClose
        ? texts.face.further
        : check.step === "closer"
          ? texts.face.closer
          : move === undefined
            ? texts.face.ahead
            : texts.face.moves[move]
  return (
    <ScanLayout
      title={words.title}
      hint={check?.wrongWay && !tooClose ? texts.face.wrongWay : words.hint}
      onBack={onBack}
      light={light}
      onLight={setLight}
      // A turned head is not in place either, and has an arrow to follow.
      oval={tooClose || (move === undefined && check?.step !== "passed" && !inPlace)}
      arrow={tooClose ? undefined : move}
      done={
        check === null || check.step === "closer" ? 0 : check.done + (move === undefined ? 0 : 1)
      }
      now={check === null ? undefined : check.done + (move === undefined ? 0 : 1)}
      footer={
        <>
          {TestFace && <TestFace check={check} onLook={onLook} />}
          {check === null && <MainButton label={texts.face.ready} onPress={start} />}
        </>
      }
    >
      {FaceCamera ? (
        <FaceCamera onLook={onLook} onTrouble={setTrouble} />
      ) : (
        <FaceDrawing move={move} />
      )}
    </ScanLayout>
  )
}
