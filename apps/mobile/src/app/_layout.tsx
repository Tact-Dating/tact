import "../errors/catchAll.ts"

import { RegistryContext, RegistryProvider, useAtomSet, useAtomValue } from "@effect/atom-react"
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular"
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold"
import { hasToAgreeAgain, hasWithdrawn, isClosed, Unauthorized } from "@tact/api"
import { Cause } from "effect"
import { useFonts } from "expo-font"
import { DarkTheme, Stack, ThemeProvider } from "expo-router"
import { StatusBar } from "expo-status-bar"
import * as WebBrowser from "expo-web-browser"
import { useCallback, useContext, useEffect, useRef } from "react"
import { Platform } from "react-native"
import { GestureHandlerRootView } from "react-native-gesture-handler"
import { SafeAreaProvider } from "react-native-safe-area-context"
import { NewConsent } from "../account/NewConsent.tsx"
import { TactApi, updateNeededAtom } from "../api.ts"
import { ScreenCover } from "../capture/ScreenCover.tsx"
import { KeepChats } from "../chat/KeepChats.tsx"
import { copyAtom, useCopy } from "../chat/saved.ts"
import { forgetPictures as forgetCompared } from "../compare/files.ts"
import { KnowScreen } from "../errors/KnowScreen.tsx"
import { Probe } from "../errors/Probe.tsx"
import { Invitations } from "../invites/Invitations.tsx"
import { KeepLoaded } from "../KeepLoaded.tsx"
import { KeepOutbox } from "../offline/KeepOutbox.tsx"
import { outboxAtom } from "../offline/outbox.ts"
import { ClosedAccount } from "../safety/ClosedAccount.tsx"
import { ShowSafetyNews } from "../safety/ShowSafetyNews.tsx"
import { askWhoIAmAtom, sessionAtom } from "../session.ts"
import { SignUp } from "../signup/SignUp.tsx"
import { UpdateNeeded } from "../UpdateNeeded.tsx"
import { useClock } from "../ui/Clock.tsx"
import { NotSaved } from "../ui/NotSaved.tsx"
import { forgetPictures } from "../ui/PhotoView.tsx"
import { OverPlace } from "../ui/Place.tsx"
import { Slides } from "../ui/Slides.tsx"
import { colors } from "../ui/theme.ts"
import { useOnReturn } from "../useOnReturn.ts"
import { useNewWordLists } from "../wordLists.ts"

// In a browser the sign-in window comes back to this app, which then closes it.
WebBrowser.maybeCompleteAuthSession()

/** While a screen moves, the router shows this color around it. Its own is light gray. */
const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.pine, card: colors.pine },
}

// In case the app was closed in the middle of a comparison.
forgetCompared()

const ORDER = ["signUp", "closed", "consent", "app", "update"] as const

/** During sign-up, for example, and everywhere on Android. */
const ClockOutsideScreens = () => <StatusBar style={useClock()} />

function Screens() {
  const clock = useClock()
  const session = useAtomValue(sessionAtom)
  // After withdrawing the consent an answer can be missing too. That is not
  // sign-up: they still need the settings, for example to delete the account.
  const signedUp =
    session !== null &&
    ((session.me.next === null && session.me.hasProfile) || hasWithdrawn(session.me))
  const updateNeeded = useAtomValue(updateNeededAtom)
  const closedBy = session !== null && isClosed(session.me) ? session.me.decision : null
  const asksAgain = signedUp && hasToAgreeAgain(session.me)
  const place = asksAgain ? "consent" : signedUp ? "app" : "signUp"
  const shown = updateNeeded ? "update" : closedBy ? "closed" : place
  return (
    <>
      <KnowScreen place={shown} />
      <Probe />
      <Slides order={ORDER} at={shown}>
        {updateNeeded ? (
          <UpdateNeeded />
        ) : closedBy ? (
          <ClosedAccount decision={closedBy} />
        ) : asksAgain ? (
          <NewConsent />
        ) : signedUp ? (
          <>
            <KeepLoaded />
            <Stack
              screenOptions={{
                headerShown: false,
                statusBarStyle: clock,
                contentStyle: { backgroundColor: colors.pine },
                // Android has its own idea of this, and the steps of sign-up look like the iPhone's.
                animation: Platform.OS === "android" ? "ios_from_right" : "default",
              }}
            />
            <ShowSafetyNews />
            <Invitations />
          </>
        ) : (
          <SignUp />
        )}
      </Slides>
    </>
  )
}

/** Over the sheets too. Before sign-in there is nothing to hide. */
const CoverProfiles = () => (useAtomValue(sessionAtom) === null ? null : <ScreenCover />)

/** From sign-up on, because names are checked too. */
function KeepWordLists() {
  useNewWordLists()
  return null
}
const WordsWhenSignedIn = () => (useAtomValue(sessionAtom) === null ? null : <KeepWordLists />)

/** Notices when the account is gone, or when another phone went on with sign-up. */
function KeepSession() {
  const session = useAtomValue(sessionAtom)
  const setSession = useAtomSet(sessionAtom)
  const getMe = useAtomSet(TactApi.mutation("GetMe"), { mode: "promiseExit" })
  const registry = useContext(RegistryContext)
  const checkOnce = useRef(session !== null)

  const check = useCallback(async () => {
    if (session === null) return
    const exit = await getMe({ payload: undefined })
    const answer = () => {
      if (exit._tag === "Success") {
        const named = registry
          .get(outboxAtom)
          .findLast(({ action, savedAt }) => action._tag === "SetName" && savedAt === null)
        // The server doesn't know the new name yet.
        const name = named?.action._tag === "SetName" ? named.action.name : exit.value.name
        return { ...session, me: { ...exit.value, name } }
      }
      return Cause.squash(exit.cause) instanceof Unauthorized ? null : session
    }
    // Something newer can have happened while the server was asked.
    setSession((now) => (now === session ? answer() : now))
  }, [session, getMe, setSession, registry])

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
    Inter_400Regular,
    Inter_600SemiBold,
    TactTitle: require("../../assets/fonts/TactTitle-Regular.ttf"),
    TactTitleCyrillic: require("../../assets/fonts/TactTitleCyrillic-Regular.ttf"),
  })
  const copy = useCopy()
  if ((!ready && !failed) || copy === undefined) return null
  return (
    <RegistryProvider initialValues={[[copyAtom, copy]]}>
      <GestureHandlerRootView>
        <SafeAreaProvider>
          <ClockOutsideScreens />
          <KeepSession />
          <WordsWhenSignedIn />
          <KeepChats />
          <KeepOutbox />
          <ThemeProvider value={theme}>
            <OverPlace>
              <Screens />
            </OverPlace>
            <NotSaved />
            <CoverProfiles />
          </ThemeProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </RegistryProvider>
  )
}
