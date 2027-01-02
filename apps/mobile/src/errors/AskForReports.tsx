import { useTexts } from "../texts/useTexts.ts"
import { SecondButton } from "../ui/Button.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Text } from "../ui/Text.tsx"
import { reports } from "./notice.ts"

/** Whether we may have reports about errors. Both answers look the same, so that it is a choice. */
export function AskForReports({ onClose }: { onClose: () => void }) {
  const { links, reports: texts } = useTexts()
  const answer = (allowed: "yes" | "no") => () => {
    reports.answer(allowed)
    onClose()
  }
  return (
    <BottomSheet close={links.close} onClose={onClose}>
      <Text look="step" accessibilityRole="header">
        {texts.question}
      </Text>
      <Text color="soft" style={{ marginBottom: 14 }}>
        {texts.text}
      </Text>
      <SecondButton label={texts.send} onPress={answer("yes")} />
      <SecondButton label={texts.dontSend} onPress={answer("no")} />
    </BottomSheet>
  )
}
