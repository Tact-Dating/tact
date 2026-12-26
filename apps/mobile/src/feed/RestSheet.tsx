import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Text } from "../ui/Text.tsx"
import { REST_AFTER } from "./skipsInRow.ts"

/** Suggests a break to someone who liked nobody for a while. They can go on right away. */
export function RestSheet({ onChats, onClose }: { onChats: () => void; onClose: () => void }) {
  const { rest } = useTexts().feed
  return (
    <BottomSheet close={rest.goOn} onClose={onClose}>
      <Text look="step" accessibilityRole="header">
        {rest.title}
      </Text>
      <Text color="soft" style={{ marginBottom: 10 }}>
        {rest.text(REST_AFTER)}
      </Text>
      <MainButton label={rest.chats} onPress={onChats} />
      <LinkButton label={rest.goOn} onPress={onClose} style={{ alignSelf: "center" }} />
    </BottomSheet>
  )
}
