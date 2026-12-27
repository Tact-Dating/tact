import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { hasWithdrawn } from "@tact/api"
import { Redirect, useRouter } from "expo-router"
import { useEffect } from "react"
import { ScrollView, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Bubble } from "../chat/Bubble.tsx"
import { ChatHeader } from "../chat/ChatHeader.tsx"
import { welcomeReadAtom } from "../inbox/atoms.ts"
import { sessionAtom } from "../session.ts"
import { useDiamonds } from "../shop/useDiamonds.ts"
import { useTexts } from "../texts/useTexts.ts"
import { SmallButton } from "../ui/Button.tsx"
import { On } from "../ui/surface.tsx"
import { RoundTact } from "../ui/TactPicture.tsx"
import { Text } from "../ui/Text.tsx"
import { surfaces } from "../ui/theme.ts"

/** The first contact: the app says how chats work. Nobody would read an answer, so there is no field. */
export default function TactRoute() {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const session = useAtomValue(sessionAtom)
  const { canBuy, hasSome } = useDiamonds()
  const markRead = useAtomSet(welcomeReadAtom)
  useEffect(() => markRead(true), [markRead])
  if (session === null || hasWithdrawn(session.me)) return <Redirect href="/" />
  const { faceCheck } = session.me
  return (
    <On surface="white">
      <View
        style={{
          flex: 1,
          paddingBottom: insets.bottom + 12,
          backgroundColor: surfaces.white.ground,
        }}
      >
        <ChatHeader
          picture={<RoundTact size={50} />}
          name="Tact"
          line={texts.tact.about}
          onBack={() => (router.canGoBack() ? router.back() : router.replace("/chats"))}
        />
        <ScrollView contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingVertical: 20 }}>
          <Bubble>{texts.tact.welcome}</Bubble>
          <Bubble>{texts.tact.howChats(canBuy || hasSome)}</Bubble>
          <Bubble>{texts.tact.howGoodbye}</Bubble>
          <Bubble>{texts.tact.howReport}</Bubble>
          {faceCheck.state !== "passed" && (
            <>
              <Bubble>{texts.tact.faceCheck}</Bubble>
              <View style={{ alignSelf: "flex-start", marginTop: 4 }}>
                <SmallButton
                  label={texts.face.startShort}
                  onPress={() => router.push("/face-check")}
                />
              </View>
            </>
          )}
        </ScrollView>
        <Text look="small" color="soft" style={{ textAlign: "center" }}>
          {texts.tact.noReply}
        </Text>
      </View>
    </On>
  )
}
