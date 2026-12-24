import { useAtomSet } from "@effect/atom-react"
import { TEST_USERS } from "@tact/api/dev"
import { View } from "react-native"
import { sessionAtom } from "../session.ts"
import { MainButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

export function TestSignIn() {
  const signIn = useAtomSet(sessionAtom)
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        padding: 32,
        backgroundColor: colors.sun,
        gap: 14,
      }}
    >
      <Text look="title">Tact</Text>
      <Text style={{ marginBottom: 10 }}>
        Development only. Sign in as Ania here and as Marek on another phone or in a browser.
      </Text>
      {TEST_USERS.map(({ id, name, token }) => (
        <MainButton
          key={id}
          label={`I'm ${name}`}
          onPress={() => signIn({ me: { id, name }, token })}
        />
      ))}
    </View>
  )
}
