import { ChatNotice } from "../chat/ChatNotice.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { SmallButton } from "../ui/Button.tsx"

/**
 * Over the field, for someone who waits for an answer. It has only one button on purpose:
 * Apple refuses a "Not now" in front of the phone's own question.
 */
export function AskNote({ name, onContinue }: { name: string; onContinue: () => void }) {
  const { common, notifications } = useTexts()
  return (
    <ChatNotice title={notifications.know(name)} text={notifications.willAsk}>
      <SmallButton label={common.continue} onPress={onContinue} style={{ flexGrow: 1 }} />
    </ChatNotice>
  )
}
