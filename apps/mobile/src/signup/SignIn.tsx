import type { LoginProof } from "@tact/api"
import { View } from "react-native"
import { askProvider, providers } from "../account/askProvider.ts"
import { useTexts } from "../texts/useTexts.ts"
import { WayButton } from "../ui/Button.tsx"
import { LoginIcon } from "../ui/icons.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { night } from "../ui/theme.ts"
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
  return (
    <Screen on="dark" onBack={onBack}>
      <View style={{ gap: 16 }}>
        <Text look="big" color={night.text} accessibilityRole="header">
          {texts.signIn.title}
        </Text>
        <Text look="lead" color={night.soft}>
          {texts.signIn.text}
        </Text>
        <Text color={night.quiet}>{texts.signIn.privacy}</Text>
        <Text look="small" color={night.quiet}>
          {texts.signIn.terms}
        </Text>
      </View>
      <View style={{ gap: 12 }}>
        <Problem dark text={problem} />
        {providers.map((provider) => (
          <WayButton
            key={provider}
            label={texts.signIn.with(provider)}
            icon={<LoginIcon kind={provider} />}
            disabled={waiting}
            onPress={() =>
              ask(async () => {
                const proof = await askProvider(provider)
                return proof === null ? null : onProof(proof)
              })
            }
          />
        ))}
        <WayButton
          label={texts.signIn.withPhone}
          icon={<LoginIcon kind="phone" />}
          disabled={waiting}
          onPress={onPhone}
        />
      </View>
    </Screen>
  )
}
