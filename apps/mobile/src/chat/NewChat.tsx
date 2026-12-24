import type { ChatSummary, Taste } from "@tact/api"
import { ScrollView, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { OvalPhoto } from "../ui/OvalPhoto.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** Before the first message: who it is, and something to begin with. */
export function NewChat({
  chat: { peer, photo, about },
  ownTastes,
}: {
  chat: ChatSummary
  ownTastes: ReadonlyArray<Taste>
}) {
  const texts = useTexts()
  const shared = about?.tastes.find((taste) => ownTastes.includes(taste))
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
      <OvalPhoto photo={photo} hidden={photo?.state === "blurred"} label={peer.name} />
      {shared !== undefined && (
        <Text look="label" color={colors.gold} style={{ textAlign: "center" }}>
          {texts.feed.both[shared]}
        </Text>
      )}
      {about !== null && about.line !== "" && (
        <View style={{ gap: 8 }}>
          <Text look="step" style={{ fontSize: 28, lineHeight: 34, textAlign: "center" }}>
            {about.line}
          </Text>
          <Text look="small" color={colors.quiet} style={{ textAlign: "center" }}>
            {texts.loading.profileOf(peer.name)}
          </Text>
        </View>
      )}
    </ScrollView>
  )
}
