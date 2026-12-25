import { useTexts } from "../texts/useTexts.ts"
import { SmallButton } from "../ui/Button.tsx"
import { ChatNotice } from "./ChatNotice.tsx"

/** Above the field: a question for when the first words are said. */
export function Deeper({
  question,
  name,
  onAsk,
}: {
  question: string
  name: string
  onAsk: () => void
}) {
  const { deeper } = useTexts()
  return (
    <ChatNotice over={deeper.title} title={question}>
      <SmallButton label={deeper.ask(name)} onPress={onAsk} />
    </ChatNotice>
  )
}
