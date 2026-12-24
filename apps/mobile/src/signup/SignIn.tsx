import type { LoginProof } from "@tact/api"
import { View } from "react-native"
import { askProvider, providers } from "../account/askProvider.ts"
import { WayButton } from "../ui/Button.tsx"
import { LoginIcon } from "../ui/icons.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { night } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"

const names = { google: "Google", apple: "Apple" } as const

export function SignIn({
  onBack,
  onProof,
  onPhone,
}: {
  onBack: () => void
  onProof: (proof: LoginProof) => Promise<string | null>
  onPhone: () => void
}) {
  const { waiting, problem, ask } = useAsk()
  return (
    <Screen on="dark" onBack={onBack}>
      <View style={{ gap: 16 }}>
        <Text look="big" color={night.text} accessibilityRole="header">
          One person, one account
        </Text>
        <Text look="lead" color={night.soft}>
          Signing in makes it harder to delete the app and come back as someone new.
        </Text>
        <Text color={night.quiet}>
          Your email stays hidden. People see your name only in a chat with you.
        </Text>
        <Text look="small" color={night.quiet}>
          By continuing you agree to our Terms of service and Privacy policy.
        </Text>
      </View>
      <View style={{ gap: 12 }}>
        <Problem dark text={problem} />
        {providers.map((provider) => (
          <WayButton
            key={provider}
            label={`Continue with ${names[provider]}`}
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
          label="Use my phone number"
          icon={<LoginIcon kind="phone" />}
          disabled={waiting}
          onPress={onPhone}
        />
      </View>
    </Screen>
  )
}
