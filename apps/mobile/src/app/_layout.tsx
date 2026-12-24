import { RegistryProvider, useAtomValue } from "@effect/atom-react"
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular"
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold"
import { Newsreader_400Regular } from "@expo-google-fonts/newsreader/400Regular"
import { useFonts } from "expo-font"
import { Stack } from "expo-router"
import { StatusBar } from "expo-status-bar"
import type { ComponentType } from "react"
import { SafeAreaProvider } from "react-native-safe-area-context"
import { sessionAtom } from "../session.ts"
import { SignIn } from "../ui/SignIn.tsx"
import { colors } from "../ui/theme.ts"

// Release builds drop this branch, and the test users with it. CI checks that.
const TestSignIn: ComponentType | null = __DEV__
  ? require("../dev/TestSignIn.tsx").TestSignIn
  : null

function Screens() {
  const session = useAtomValue(sessionAtom)
  if (session === null) return TestSignIn ? <TestSignIn /> : <SignIn />
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.white } }}
    />
  )
}

export default function Layout() {
  const [ready, failed] = useFonts({ Inter_400Regular, Inter_600SemiBold, Newsreader_400Regular })
  if (!ready && !failed) return null
  return (
    <RegistryProvider>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <Screens />
      </SafeAreaProvider>
    </RegistryProvider>
  )
}
