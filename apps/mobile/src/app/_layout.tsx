import { RegistryProvider, useAtomSet, useAtomValue } from "@effect/atom-react"
import { Onest_400Regular } from "@expo-google-fonts/onest/400Regular"
import { Onest_500Medium } from "@expo-google-fonts/onest/500Medium"
import { Onest_600SemiBold } from "@expo-google-fonts/onest/600SemiBold"
import { Spectral_400Regular } from "@expo-google-fonts/spectral/400Regular"
import { hasWithdrawn, isClosed, Unauthorized } from "@tact/api"
import { Cause } from "effect"
import { useFonts } from "expo-font"
import { DarkTheme, Stack, ThemeProvider } from "expo-router"
import { StatusBar } from "expo-status-bar"
import * as WebBrowser from "expo-web-browser"
import { useCallback, useEffect, useRef } from "react"
import { Platform } from "react-native"
import { GestureHandlerRootView } from "react-native-gesture-handler"
import { SafeAreaProvider } from "react-native-safe-area-context"
import { TactApi } from "../api.ts"
import { KeepLoaded } from "../KeepLoaded.tsx"
import { ClosedAccount } from "../safety/ClosedAccount.tsx"
import { ShowSafetyNews } from "../safety/ShowSafetyNews.tsx"
import { askWhoIAmAtom, sessionAtom } from "../session.ts"
import { SignUp } from "../signup/SignUp.tsx"
import { NotSaved } from "../ui/NotSaved.tsx"
import { forgetPictures } from "../ui/PhotoView.tsx"
import { SheetPlace } from "../ui/Sheet.tsx"
import { Slides } from "../ui/Slides.tsx"
import { colors } from "../ui/theme.ts"
import { useOnReturn } from "../useOnReturn.ts"

// In a browser the sign-in window comes back to this app, which then closes it.
WebBrowser.maybeCompleteAuthSession()

/** While a screen moves, the router shows this color around it. Its own is light gray. */
const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.ground, card: colors.ground },
}

const ORDER = ["signUp", "closed", "app"] as const

function Screens() {
  const session = useAtomValue(sessionAtom)
  // After withdrawing the consent an answer can be missing too. That is not
  // sign-up: they still need the settings, for example to delete the account.
  const signedUp =
    session !== null &&
    ((session.me.next === null && session.me.hasProfile) || hasWithdrawn(session.me))
  const closedBy = session !== null && isClosed(session.me) ? session.me.decision : null
  return (
    <Slides order={ORDER} at={closedBy ? "closed" : signedUp ? "app" : "signUp"}>
      {closedBy ? (
        <ClosedAccount decision={closedBy} />
      ) : signedUp ? (
        <>
          <KeepLoaded />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.ground },
              // Android has its own idea of this, and the steps of sign-up look like the iPhone's.
              animation: Platform.OS === "android" ? "ios_from_right" : "default",
            }}
          />
          <ShowSafetyNews />
        </>
      ) : (
        <SignUp />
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

  const asked = useAtomValue(askWhoIAmAtom)
  const answered = useRef(asked)
  useEffect(() => {
    if (answered.current === asked) return
    answered.current = asked
    void check()
  }, [asked, check])

  // Whoever uses this phone next must not find the photos that this person saw.
  const wasSignedIn = useRef(false)
  const signedIn = session !== null
  useEffect(() => {
    if (wasSignedIn.current && !signedIn) forgetPictures()
    wasSignedIn.current = signedIn
  }, [signedIn])
  return null
}

export default function Layout() {
  const [ready, failed] = useFonts({
    Onest_400Regular,
    Onest_500Medium,
    Onest_600SemiBold,
    Spectral_400Regular,
  })
  if (!ready && !failed) return null
  return (
    <RegistryProvider>
      <GestureHandlerRootView>
        <SafeAreaProvider>
          <StatusBar style="light" />
          <KeepSession />
          <ThemeProvider value={theme}>
            <SheetPlace>
              <Screens />
            </SheetPlace>
            <NotSaved />
          </ThemeProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </RegistryProvider>
  )
}
