import type { ProfileChange } from "@tact/api"
import type { ReactNode } from "react"
import { View } from "react-native"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { useSaving } from "../saving.ts"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { Missing, useMissing } from "../ui/Missing.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { useAsk } from "../useAsk.ts"
import type { StepProps } from "./steps.ts"

/**
 * The frame around each step of the profile. In sign-up it has a button to go on.
 * Later there is none, because every change saves itself.
 */
export function StepScreen({
  title,
  text,
  progress,
  onBack,
  onDone,
  onTakenBack,
  change,
  typing = false,
  wrong = null,
  action,
  isReady = () => true,
  problem,
  above,
  below,
  long = false,
  children,
}: Pick<StepProps, "progress" | "onBack" | "onDone" | "onTakenBack"> & {
  title: string
  /** What people should know before they answer. */
  text?: string
  /** What this step has to save. */
  change: ProfileChange
  /** While words are being typed, which are saved on the way out. */
  typing?: boolean
  /** Why it can't be saved like this. */
  wrong?: string | null
  /** What the button says, when it isn't "Continue". */
  action?: string | undefined
  /** From `useMissing`, when this step needs an answer. */
  isReady?: () => boolean
  /** Anything else that went wrong on this screen. */
  problem?: string | null
  /** Right above and under the button. */
  above?: ReactNode
  below?: ReactNode
  /** More than fits on a phone: the button stays in sight while the rest scrolls. */
  long?: boolean
  children: ReactNode
}) {
  const texts = useTexts()
  const going = useAsk()
  const { blocked, note: needs } = useNeedsInternet()
  const { isReady: isRight, gapOf } = useMissing({ wrong })
  const leave = useSaving({
    value: change,
    typing,
    wrong,
    off: progress !== undefined,
    save: async (change) => (await onDone(change)) === null,
    onTakenBack,
  })
  const back =
    onBack &&
    (() => {
      leave()
      onBack()
    })
  const end = (
    <View style={{ gap: 14 }}>
      {above}
      <Missing
        gap={gapOf("wrong")}
        otherwise={<Problem text={wrong ?? problem ?? going.problem} />}
      />
      {progress && needs}
      {progress && (
        <MainButton
          disabled={blocked}
          label={action ?? texts.common.continue}
          waiting={going.waiting && texts.loading.saving}
          onPress={() => {
            if (isReady() && isRight()) void going.ask(() => onDone(change))
          }}
        />
      )}
      {below}
    </View>
  )
  const stays = long && progress !== undefined
  return (
    <Screen progress={progress} onBack={back} {...(stays && { bottom: end })}>
      <View>
        <Text look="title" accessibilityRole="header">
          {title}
        </Text>
        {text !== undefined && (
          <Text look="lead" color="soft" style={{ marginTop: 12 }}>
            {text}
          </Text>
        )}
        {children}
      </View>
      {!stays && end}
    </Screen>
  )
}
