import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import type { FileTrouble } from "./thread.ts"

/** The same file would only be refused again for the other reasons. */
const canRetry = (trouble: FileTrouble) => trouble === "unreachable" || trouble === "notNow"

/** Stands under a file that didn't get to the server. */
export function NotSent({
  trouble,
  problems,
  onRetry,
  onDrop,
}: {
  trouble: FileTrouble
  problems: Record<FileTrouble, string>
  onRetry: () => void
  onDrop: () => void
}) {
  const texts = useTexts()
  return (
    <View>
      <Text
        look="small"
        color={colors.rose}
        accessibilityLiveRegion="polite"
        style={{ alignSelf: "flex-end", textAlign: "right", maxWidth: "78%", marginTop: 6 }}
      >
        {problems[trouble]}
      </Text>
      <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
        <LinkButton label={texts.chatPhoto.drop} onPress={onDrop} />
        {canRetry(trouble) && <LinkButton label={texts.common.tryAgain} onPress={onRetry} />}
      </View>
    </View>
  )
}
