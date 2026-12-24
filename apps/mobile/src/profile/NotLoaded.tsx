import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton } from "../ui/Button.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** Instead of the own profile, while it loads or when it can't. */
export function NotLoaded({
  failed,
  onBack,
  onAgain,
}: {
  failed: boolean
  onBack?: () => void
  onAgain: () => void
}) {
  const texts = useTexts()
  return (
    <Screen onBack={onBack}>
      {failed && (
        <View style={{ alignItems: "flex-start" }}>
          <Text color={colors.quiet}>{texts.common.unreachable}</Text>
          <LinkButton label={texts.common.tryAgain} onPress={onAgain} style={{ marginLeft: -8 }} />
        </View>
      )}
    </Screen>
  )
}
