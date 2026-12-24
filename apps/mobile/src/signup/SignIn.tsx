import type { LoginProof, Provider } from "@tact/api"
import { useRef, useState } from "react"
import { type HostInstance, View } from "react-native"
import { askProvider, providers } from "../account/askProvider.ts"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton, SecondButton } from "../ui/Button.tsx"
import { LoginIcon } from "../ui/icons.tsx"
import { Photo } from "../ui/Photo.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"

/** How far the photo goes on behind the title, where it is almost dark. */
const OVERLAP = 40

export function SignIn({
  onBack,
  onProof,
  onPhone,
}: {
  onBack: () => void
  onProof: (proof: LoginProof) => Promise<string | null>
  onPhone: () => void
}) {
  const texts = useTexts()
  const { waiting, problem, ask } = useAsk()
  const [asked, setAsked] = useState<Provider | null>(null)
  // The photo takes the room that the words leave, down from the top of the screen.
  const [wordsAt, setWordsAt] = useState(0)
  const words = useRef<HostInstance>(null)
  return (
    <Screen onBack={onBack} behind={wordsAt > 0 && <Photo height={wordsAt + OVERLAP} />}>
      <View />
      <View
        ref={words}
        onLayout={() => words.current?.measureInWindow((_x, y) => setWordsAt(Math.max(0, y)))}
      >
        <Text look="title" accessibilityRole="header" style={{ textAlign: "center" }}>
          {texts.signIn.title}
        </Text>
        <Text color={colors.soft} style={{ textAlign: "center", marginTop: 10, marginBottom: 28 }}>
          {texts.signIn.text}
        </Text>
        <View style={{ gap: 12 }}>
          <Problem text={problem} />
          {providers.map((provider, index) => {
            // The first way is the main button, whichever one this build has.
            const Button = index === 0 ? MainButton : SecondButton
            return (
              <Button
                key={provider}
                label={texts.signIn.with(provider)}
                icon={
                  <LoginIcon
                    kind={provider}
                    color={waiting ? colors.onOff : index === 0 ? colors.onWhite : colors.text}
                  />
                }
                disabled={waiting}
                waiting={waiting && asked === provider && texts.loading.signIn}
                onPress={() =>
                  ask(async () => {
                    setAsked(provider)
                    const proof = await askProvider(provider)
                    return proof === null ? null : onProof(proof)
                  })
                }
              />
            )
          })}
          <SecondButton
            label={texts.signIn.withPhone}
            icon={<LoginIcon kind="phone" />}
            disabled={waiting}
            onPress={onPhone}
          />
        </View>
        <Text
          look="small"
          color={colors.quiet}
          style={{ fontSize: 13, lineHeight: 19, textAlign: "center", marginTop: 20 }}
        >
          {texts.signIn.terms}
        </Text>
      </View>
    </Screen>
  )
}
