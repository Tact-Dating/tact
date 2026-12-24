import type { ReactNode } from "react"
import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import type { StepProps } from "./steps.ts"

/** The frame around each step of the profile. */
export function StepScreen({
  title,
  progress,
  onBack,
  action,
  disabled,
  waiting = false,
  problem,
  onAction,
  above,
  below,
  children,
}: Pick<StepProps, "progress" | "onBack"> & {
  title: string
  /** What the button says, when it isn't "Continue" or "Save". */
  action?: string | undefined
  disabled: boolean
  waiting?: boolean
  problem: string | null
  onAction: () => void
  /** Right above and under the button. */
  above?: ReactNode
  below?: ReactNode
  children: ReactNode
}) {
  const texts = useTexts()
  return (
    <Screen progress={progress} onBack={onBack}>
      <View>
        <Text look="title" accessibilityRole="header">
          {title}
        </Text>
        {children}
      </View>
      <View style={{ gap: 14 }}>
        {above}
        <Problem text={problem} />
        <MainButton
          label={action ?? (progress ? texts.common.continue : texts.steps.save)}
          disabled={disabled}
          waiting={waiting && texts.loading.saving}
          onPress={onAction}
        />
        {below}
      </View>
    </Screen>
  )
}
