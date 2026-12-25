import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { SmallButton } from "../ui/Button.tsx"
import { ChatNotice } from "./ChatNotice.tsx"

/** Stands under a message that seems to ask for money. The one who wrote it doesn't know. */
export function MoneyNote({
  name,
  onFine,
  onWrong,
}: {
  name: string
  onFine: () => void
  onWrong: () => void
}) {
  const texts = useTexts().money
  return (
    <View style={{ marginVertical: 8 }}>
      <ChatNotice title={texts.title(name)} text={texts.text}>
        <SmallButton main={false} label={texts.fine} onPress={onFine} />
        <SmallButton label={texts.wrong} onPress={onWrong} />
      </ChatNotice>
    </View>
  )
}
