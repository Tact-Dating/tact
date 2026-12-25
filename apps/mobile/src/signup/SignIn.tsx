import type { LoginProof, Provider } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { askProvider, providers } from "../account/askProvider.ts"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { SecondButton } from "../ui/Button.tsx"
import { LoginIcon } from "../ui/icons.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"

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
  const { blocked, note: needs } = useNeedsInternet()
  const [asked, setAsked] = useState<Provider | null>(null)
  const ink = waiting ? colors.white : colors.ink
  return (
    <Screen onBack={onBack} scene="window" topHeight={276}>
      <View style={{ gap: 12 }}>
        <Text look="title" accessibilityRole="header">
          {texts.signIn.title}
        </Text>
        <Text look="lead" color="soft">
          {texts.signIn.text}
        </Text>
      </View>
      <View>
        <View style={{ gap: 10 }}>
          {needs ?? <Problem text={problem} />}
          {providers.map((provider) => (
            <SecondButton
              key={provider}
              label={texts.signIn.with(provider)}
              icon={<LoginIcon kind={provider} color={ink} />}
              disabled={waiting || blocked}
              waiting={waiting && asked === provider && texts.loading.signIn}
              onPress={() =>
                ask(async () => {
                  setAsked(provider)
                  const proof = await askProvider(provider)
                  return proof === null ? null : onProof(proof)
                })
              }
            />
          ))}
          <SecondButton
            label={texts.signIn.withPhone}
            icon={<LoginIcon kind="phone" color={ink} />}
            disabled={waiting || blocked}
            onPress={onPhone}
          />
        </View>
        <Text look="small" color="soft" style={{ textAlign: "center", marginTop: 16 }}>
          {texts.signIn.terms}
        </Text>
      </View>
    </Screen>
  )
}
