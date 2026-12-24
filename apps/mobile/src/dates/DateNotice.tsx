import { ChatNotice } from "../chat/ChatNotice.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { SmallButton } from "../ui/Button.tsx"

/** Above the field in a chat: something about a date that can wait until they have finished writing. */
export function DateNotice({
  title,
  action,
  onAction,
  onLater,
}: {
  title: string
  action: string
  onAction: () => void
  onLater: () => void
}) {
  const texts = useTexts()
  return (
    <ChatNotice sticker="glasses" title={title}>
      <SmallButton
        main={false}
        label={texts.dates.notYet}
        onPress={onLater}
        style={{ flexGrow: 1 }}
      />
      <SmallButton label={action} onPress={onAction} style={{ flexGrow: 1 }} />
    </ChatNotice>
  )
}
