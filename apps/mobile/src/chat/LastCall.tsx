import { useTexts } from "../texts/useTexts.ts"
import { SmallButton } from "../ui/Button.tsx"
import { ChatNotice } from "./ChatNotice.tsx"
import { hoursOrMinutes } from "./timeLeft.ts"

/** Shortly before the chat disappears: the other person is still waiting for an answer. */
export function LastCall({
  left,
  onGoodbye,
  onAnswer,
}: {
  left: number
  onGoodbye: () => void
  onAnswer: () => void
}) {
  const texts = useTexts()
  return (
    <ChatNotice
      title={texts.lastCall.title}
      text={texts.lastCall.text(hoursOrMinutes(Math.max(left, 1), texts))}
    >
      <SmallButton
        main={false}
        label={texts.lastCall.goodbye}
        onPress={onGoodbye}
        style={{ flexGrow: 1 }}
      />
      <SmallButton label={texts.lastCall.answer} onPress={onAnswer} style={{ flexGrow: 1 }} />
    </ChatNotice>
  )
}
