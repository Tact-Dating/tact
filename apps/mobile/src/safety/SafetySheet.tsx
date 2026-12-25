import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton, SmallButton } from "../ui/Button.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** The ways to leave someone: a goodbye in a chat, and blocking and reporting everywhere. */
export function SafetySheet({
  chatWith,
  hasChat = chatWith !== undefined,
  onGoodbye,
  onBlock,
  onReport,
  onClose,
}: {
  /** Their name in a chat. Missing for someone from the feed. */
  chatWith?: string
  /** There is a chat to lose, also when this opens somewhere else. */
  hasChat?: boolean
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
          <Text color="soft" style={{ marginBottom: 10 }}>
            {texts.safety.text(chatWith)}
          </Text>
          <MainButton label={texts.lastCall.goodbye} onPress={onGoodbye} />
          <Text look="heading" style={{ marginTop: 16 }}>
            {texts.safety.wrong}
          </Text>
        </>
      )}
      <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
        <Way
          label={texts.safety.block}
          hint={hasChat ? texts.safety.blockHint : texts.safety.personBlockHint}
          onPress={onBlock}
        />
        <Way
          danger
          label={texts.safety.report}
          hint={hasChat ? texts.safety.reportHint : texts.safety.personReportHint}
          onPress={onReport}
        />
      </View>
    </BottomSheet>
  )
}

function Way({
  hint,
  danger = false,
  ...button
}: {
  label: string
  hint: string
  danger?: boolean
  onPress: () => void
}) {
  return (
    <View style={{ flex: 1, gap: 8 }}>
      <SmallButton
        {...button}
        main={danger}
        accessibilityHint={hint}
        {...(danger && { style: { backgroundColor: colors.brick } })}
      />
      <Text look="small" color="soft" style={{ fontSize: 13, lineHeight: 19, textAlign: "center" }}>
        {hint}
      </Text>
    </View>
  )
}
