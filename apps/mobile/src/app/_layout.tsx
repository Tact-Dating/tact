import { RegistryProvider, useAtomSet, useAtomValue } from "@effect/atom-react"
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular"
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold"
import { Newsreader_400Regular } from "@expo-google-fonts/newsreader/400Regular"
import { Spectral_400Regular } from "@expo-google-fonts/spectral/400Regular"
import { hasWithdrawn, Unauthorized } from "@tact/api"
import { Cause } from "effect"
import { useFonts } from "expo-font"
import { Stack } from "expo-router"
import { StatusBar } from "expo-status-bar"
import * as WebBrowser from "expo-web-browser"
import { useCallback, useEffect, useRef } from "react"
import { Platform } from "react-native"
import { SafeAreaProvider } from "react-native-safe-area-context"
import { TactApi } from "../api.ts"
import { sessionAtom } from "../session.ts"
import { SignUp } from "../signup/SignUp.tsx"
import { Slides } from "../ui/Slides.tsx"
import { colors } from "../ui/theme.ts"
import { useOnReturn } from "../useOnReturn.ts"

// In a browser the sign-in window comes back to this app, which then closes it.
WebBrowser.maybeCompleteAuthSession()

const ORDER = ["signUp", "app"] as const

function Screens() {
  const session = useAtomValue(sessionAtom)
  // After withdrawing the consent an answer can be missing too. That is not
  // sign-up: they still need the settings, for example to delete the account.
  const signedUp = session !== null && (session.me.next === null || hasWithdrawn(session.me))
  return (
    <Slides order={ORDER} at={signedUp ? "app" : "signUp"}>
      {signedUp ? (
        <>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.white },
              // Android has its own idea of this, and the steps of sign-up look like the iPhone's.
              animation: Platform.OS === "android" ? "ios_from_right" : "default",
            }}
          />
        </>
      ) : (
        <>
          <StatusBar style="dark" />
          <SignUp />
        </>
      )}
    </Slides>
  )
}

/** Notices when the account is gone, or when another phone went on with sign-up. */
function KeepSession() {
  const session = useAtomValue(sessionAtom)
  const setSession = useAtomSet(sessionAtom)
  const getMe = useAtomSet(TactApi.mutation("GetMe"), { mode: "promiseExit" })
  const checkOnce = useRef(session !== null)

  const check = useCallback(async () => {
    if (session === null) return
    const exit = await getMe({ payload: undefined })
    const answer = () => {
      if (exit._tag === "Success") return { ...session, me: exit.value }
      return Cause.squash(exit.cause) instanceof Unauthorized ? null : session
    }
    // Something newer can have happened while the server was asked.
    setSession((now) => (now === session ? answer() : now))
  }, [session, getMe, setSession])

  useEffect(() => {
    if (!checkOnce.current) return
    checkOnce.current = false
    void check()
  }, [check])
  useOnReturn(check)
  return null
}

export default function Layout() {
  const [ready, failed] = useFonts({
    Inter_400Regular,
    Inter_600SemiBold,
    Newsreader_400Regular,
    Spectral_400Regular,
  })
  if (!ready && !failed) return null
  return (
    <RegistryProvider>
      <SafeAreaProvider>
        <KeepSession />
        <Screens />
      </SafeAreaProvider>
    </RegistryProvider>
  )
}
