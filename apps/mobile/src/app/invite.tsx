import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { hasWithdrawn, type InviteCode, spacedCode } from "@tact/api"
import { Redirect } from "expo-router"
import { Share, View } from "react-native"
import { problemOf } from "../account/problems.ts"
import { useTakeAnswer } from "../ahead.ts"
import { inviteAhead, inviteAtom, TactApi } from "../api.ts"
import { messageWith } from "../invites/linkOf.ts"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { sessionAtom } from "../session.ts"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { BottomLink, MainButton } from "../ui/Button.tsx"
import { TextBar } from "../ui/Loading.tsx"
import { Loads } from "../ui/Loads.tsx"
import { Paper } from "../ui/Paper.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { useAsk } from "../useAsk.ts"
import { useLoaded } from "../useLoaded.ts"

export default function InviteRoute() {
  const session = useAtomValue(sessionAtom)
  if (session === null || hasWithdrawn(session.me)) return <Redirect href="/" />
  return <OwnLink />
}

/** The own link, to send with any other app. */
function OwnLink() {
  const texts = useTexts()
  const language = useLanguage()
  const loaded = useLoaded(inviteAtom, { fresh: true })
  const code = loaded.value?.code
  const set = useAtomSet(TactApi.mutation("SetInvite"), { mode: "promiseExit" })
  const take = useTakeAnswer(inviteAhead)
  const { waiting, problem, ask } = useAsk()
  const { blocked, note } = useNeedsInternet()

  const send = async (code: InviteCode) => {
    try {
      await Share.share({ message: messageWith(code, texts, language) })
      return null
    } catch (error) {
      // A browser calls it an error when someone closes the list of apps.
      if (error instanceof Error && error.name === "AbortError") return null
      throw error
    }
  }
  // Nobody should think that the link is off before it is.
  const change = async (on: boolean) => {
    const exit = await set({ payload: { on } })
    if (exit._tag === "Success") take(exit.value)
    return problemOf(exit, texts)
  }

  return (
    <SettingsScreen
      surface="pine"
      title={texts.invite.row}
      footer={
        <View style={{ gap: 8, marginTop: 24 }}>
          <Problem text={problem} />
          {code === null ? (
            <>
              {note}
              <MainButton
                label={texts.invite.again}
                waiting={waiting && texts.loading.moment}
                disabled={blocked}
                onPress={() => ask(() => change(true))}
              />
            </>
          ) : (
            <>
              <MainButton
                label={texts.invite.send}
                disabled={code === undefined}
                onPress={() => code && ask(() => send(code))}
              />
              {note}
              <BottomLink
                label={texts.invite.off}
                disabled={code === undefined || waiting || blocked}
                onPress={() => ask(() => change(false))}
              />
            </>
          )}
        </View>
      }
    >
      <Text look="lead" color="soft">
        {code === null ? texts.invite.isOff : texts.invite.text}
      </Text>
      {code !== null && (
        <>
          <Paper
            surface="butter"
            seed={7}
            tilt={-0.8}
            style={{ marginTop: 26, paddingTop: 20, paddingHorizontal: 20, paddingBottom: 16 }}
          >
            <Text look="lead">
              {process.env.EXPO_PUBLIC_SITE_ADDRESS
                ? texts.invite.message
                : texts.invite.messageWithCode}
            </Text>
            <View
              style={{
                marginTop: 14,
                paddingTop: 12,
                borderTopWidth: 1,
                borderTopColor: "#D9B65F",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                minHeight: 46,
              }}
            >
              <Text style={{ fontSize: 15 }}>{texts.invite.yourCode}</Text>
              <Loads loaded={loaded} shapes={<TextBar width={110} height={22} />}>
                {({ code }) =>
                  code !== null && (
                    <Text
                      look="heading"
                      selectable
                      style={{ fontSize: 27, lineHeight: 33, letterSpacing: 1.6 }}
                    >
                      {spacedCode(code)}
                    </Text>
                  )
                }
              </Loads>
            </View>
          </Paper>
          <Text color="soft" style={{ marginTop: 24 }}>
            {texts.invite.privacy}
          </Text>
        </>
      )}
    </SettingsScreen>
  )
}
