import type { ChatSummary } from "@tact/api"
import { ScrollView, View } from "react-native"
import { type InCommon, inCommonText, nothing } from "../profile/shared.ts"
import { useShownName, useTexts } from "../texts/useTexts.ts"
import { PersonPhoto } from "../ui/Person.tsx"
import { Text } from "../ui/Text.tsx"

/** Before the first message: who it is, and something to begin with. */
export function NewChat({
  chat: { peer, photo, about },
  own,
}: {
  chat: ChatSummary
  own: InCommon
}) {
  const texts = useTexts()
  const shown = useShownName()
  const shared = inCommonText(own, about ?? nothing, texts)
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      alwaysBounceVertical={false}
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: "center",
        alignItems: "center",
        gap: 18,
        paddingHorizontal: 32,
        paddingVertical: 20,
      }}
    >
      <View accessible accessibilityRole="image" accessibilityLabel={shown(peer.name)}>
        <PersonPhoto width={196} height={246} photo={photo} />
      </View>
      {about !== null && about.line !== "" && (
        <Text look="step" style={{ fontSize: 28, lineHeight: 32, textAlign: "center" }}>
          {about.line}
        </Text>
      )}
      {shared !== null && (
        <Text color="soft" style={{ textAlign: "center" }}>
          {shared}
        </Text>
      )}
    </ScrollView>
  )
}
