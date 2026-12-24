import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton, SecondButton } from "../ui/Button.tsx"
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
    <BottomSheet close={back} onClose={onClose}>
      <Text look="step" accessibilityRole="header">
        {inChat ? texts.safety.title : texts.safety.personTitle}
      </Text>
      {inChat && (
        <>
          <Text color={colors.quiet} style={{ marginBottom: 10 }}>
            {texts.safety.text(chatWith)}
          </Text>
          <MainButton label={texts.lastCall.goodbye} disabled={waiting} onPress={onGoodbye} />
          <Text look="label" style={{ marginTop: 16 }}>
            {texts.safety.wrong}
          </Text>
        </>
      )}
      <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
        <Way
          label={texts.safety.block}
          hint={hasChat ? texts.safety.blockHint : texts.safety.personBlockHint}
          waiting={waiting && texts.loading.moment}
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
      <LinkButton label={back} onPress={onClose} style={{ alignSelf: "center" }} />
    </BottomSheet>
  )
}

function Way({
  hint,
  ...button
}: {
  label: string
  hint: string
  danger?: boolean
  disabled?: boolean
  waiting?: string | false
  onPress: () => void
}) {
  return (
    <View style={{ flex: 1, gap: 8 }}>
      <SecondButton {...button} accessibilityHint={hint} style={{ minHeight: 48 }} />
      <Text
        look="small"
        color={colors.soft}
        style={{ fontSize: 13, lineHeight: 19, textAlign: "center" }}
      >
        {hint}
      </Text>
    </View>
  )
}
