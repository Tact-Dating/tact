import type { ChatSummary } from "@tact/api"
import { Image, Modal, ScrollView, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** Two people like each other. Here someone learns the other's name for the first time. */
export function Match({
  chat,
  onTalk,
  onClose,
}: {
  chat: ChatSummary
  onTalk: () => void
  onClose: () => void
}) {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <ScrollView
        accessibilityViewIsModal
        alwaysBounceVertical={false}
        style={{ backgroundColor: colors.deepBurgundy }}
        contentContainerStyle={{
          flexGrow: 1,
          width: "100%",
          maxWidth: 480,
          alignSelf: "center",
          paddingTop: insets.top + 24,
          paddingBottom: Math.max(insets.bottom + 4, 18),
          paddingHorizontal: 24,
        }}
      >
        <View accessible={false} style={{ flex: 1, minHeight: 220, justifyContent: "center" }}>
          <Image
            source={require("../../assets/hands.png")}
            resizeMode="contain"
            style={{ width: "100%", height: 260 }}
          />
        </View>
        <Text look="huge" accessibilityRole="header" style={{ fontSize: 50, lineHeight: 56 }}>
          {texts.match.title}
        </Text>
        <Text look="lead" color={colors.soft} style={{ marginTop: 12, marginBottom: 30 }}>
          {texts.match.text(chat.peer.name)}
        </Text>
        <MainButton label={texts.match.talk} onPress={onTalk} />
        <LinkButton
          label={texts.match.browse}
          onPress={onClose}
          style={{ alignSelf: "center", marginTop: 6 }}
        />
      </ScrollView>
    </Modal>
  )
}
