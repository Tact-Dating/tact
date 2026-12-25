import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink, MainButton } from "../ui/Button.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"

interface Way {
  readonly label: string
  readonly onPress: () => void
}

/** For a number that is theirs, but opens another account. */
export function TakenNumber({
  text,
  best,
  other,
  waiting = false,
  problem = null,
  onBack,
}: {
  text: string
  best: Way
  other: Way
  /** Says what is going on while `best` asks the server. */
  waiting?: string | false
  problem?: string | null
  onBack?: () => void
}) {
  const texts = useTexts()
  return (
    <Screen {...(onBack && { onBack })}>
      <View style={{ gap: 14, marginTop: 14 }}>
        <Text look="title" accessibilityRole="header">
          {texts.logins.takenTitle}
        </Text>
        <Text look="lead" color="soft">
          {text}
        </Text>
        <Problem text={problem} />
      </View>
      <View style={{ gap: 8 }}>
        <MainButton label={best.label} waiting={waiting} onPress={best.onPress} />
        <BottomLink label={other.label} onPress={other.onPress} />
      </View>
    </Screen>
  )
}
