import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import type { FileTrouble } from "./thread.ts"

/** The same file would only be refused again for the other reasons. */
const canRetry = (trouble: FileTrouble) => trouble === "unreachable" || trouble === "notNow"

/** Stands under a file that didn't get to the server. */
export function NotSent({
  trouble,
  problems,
  onRetry,
  onAskPerson,
  onDrop,
}: {
  trouble: FileTrouble
  problems: Record<Exclude<FileTrouble, "final">, string>
  onRetry: () => void
  onAskPerson: () => void
  onDrop: () => void
}) {
  const texts = useTexts()
  return (
    <View>
      <Text
        look="small"
        color="danger"
        accessibilityLiveRegion="polite"
        style={{ alignSelf: "flex-end", textAlign: "right", maxWidth: "78%", marginTop: 6 }}
      >
        {trouble === "final" ? texts.chatPhoto.final : problems[trouble]}
      </Text>
      <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
        <LinkButton label={texts.chatPhoto.drop} onPress={onDrop} />
        {trouble === "refused" && (
          <LinkButton label={texts.photos.askPerson} onPress={onAskPerson} />
        )}
        {canRetry(trouble) && <LinkButton label={texts.common.tryAgain} onPress={onRetry} />}
      </View>
    </View>
  )
}
