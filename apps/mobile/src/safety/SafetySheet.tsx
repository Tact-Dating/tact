import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink, MainButton, SmallButton } from "../ui/Button.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** The ways to leave someone: a goodbye in a chat, and blocking and reporting everywhere. */
export function SafetySheet({
  chatWith,
  hasChat = chatWith !== undefined,
  waiting,
  problem,
  onGoodbye,
  onBlock,
  onReport,
  onClose,
}: {
  /** Their name in a chat. Missing for someone from the feed. */
  chatWith?: string
  /** There is a chat to lose, also when this opens somewhere else. */
  hasChat?: boolean
  waiting: boolean
  problem: string | null
  onGoodbye?: () => void
  onBlock: () => void
  onReport: () => void
  onClose: () => void
}) {
  const texts = useTexts()
  const inChat = chatWith !== undefined
  const back = inChat ? texts.goodbye.back : texts.common.back
  return (
    <BottomSheet close={back} onClose={onClose} stays={waiting}>
      <Text look="step" accessibilityRole="header">
        {inChat ? texts.safety.title : texts.safety.personTitle}
      </Text>
      {inChat && (
        <>
          <Text color="soft" style={{ marginBottom: 10 }}>
            {texts.safety.text(chatWith)}
          </Text>
          <MainButton label={texts.lastCall.goodbye} disabled={waiting} onPress={onGoodbye} />
          <Text look="heading" style={{ marginTop: 16 }}>
            {texts.safety.wrong}
          </Text>
        </>
      )}
      <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
        <Way
          label={texts.safety.block}
          hint={hasChat ? texts.safety.blockHint : texts.safety.personBlockHint}
          waiting={waiting}
          onPress={onBlock}
        />
        <Way
          danger
          label={texts.safety.report}
          hint={hasChat ? texts.safety.reportHint : texts.safety.personReportHint}
          disabled={waiting}
          onPress={onReport}
        />
      </View>
      <Problem text={problem} />
      <BottomLink label={back} disabled={waiting} onPress={onClose} />
    </BottomSheet>
  )
}

function Way({
  hint,
  danger = false,
  disabled,
  waiting = false,
  ...button
}: {
  label: string
  hint: string
  danger?: boolean
  disabled?: boolean
  waiting?: boolean
  onPress: () => void
}) {
  return (
    <View style={{ flex: 1, gap: 8 }}>
      <SmallButton
        {...button}
        main={danger}
        waiting={waiting}
        disabled={disabled === true}
        accessibilityHint={hint}
        {...(danger && !disabled && { style: { backgroundColor: colors.brick } })}
      />
      <Text look="small" color="soft" style={{ fontSize: 13, lineHeight: 19, textAlign: "center" }}>
        {hint}
      </Text>
    </View>
  )
}
