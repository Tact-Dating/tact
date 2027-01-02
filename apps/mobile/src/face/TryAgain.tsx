import { View } from "react-native"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"

/** For something that needs the internet. Without it, this says so instead of trying. */
export function TryAgain({ onPress }: { onPress: () => void }) {
  const texts = useTexts()
  const { blocked, note } = useNeedsInternet()
  return (
    <View style={{ gap: 14 }}>
      {note}
      <MainButton label={texts.common.tryAgain} disabled={blocked} onPress={onPress} />
    </View>
  )
}
