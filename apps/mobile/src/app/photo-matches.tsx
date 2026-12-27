import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { Exit } from "effect"
import { Redirect, useRouter } from "expo-router"
import { useState } from "react"
import { View } from "react-native"
import { problemOf } from "../account/problems.ts"
import { useTakeAnswer } from "../ahead.ts"
import { profileAhead, profileAtom, TactApi } from "../api.ts"
import { canCompare } from "../compare/offer.ts"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { sessionAtom } from "../session.ts"
import { dayText } from "../texts/dayText.ts"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton, SecondButton } from "../ui/Button.tsx"
import { FaceMatches } from "../ui/icons.tsx"
import { PhotoView } from "../ui/PhotoView.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { useLoaded } from "../useLoaded.ts"

/** Which of the own photos match, and the way to stop it. */
export default function PhotoMatches() {
  const router = useRouter()
  const texts = useTexts()
  const { value: profile } = useLoaded(profileAtom)
  const passed = useAtomValue(sessionAtom)?.me.faceCheck.state === "passed"
  const stop = useAtomSet(TactApi.mutation("StopComparing"), { mode: "promiseExit" })
  const take = useTakeAnswer(profileAhead)
  const { waiting, problem, ask } = useAsk()
  const { blocked, note } = useNeedsInternet()
  const [stopped, setStopped] = useState(false)
  if (profile === undefined) return null
  if (profile.matches === null) return <Redirect href="/settings" />
  const { setting, matches: same } = texts.compare
  const { agreed, photos: matched, at } = profile.matches
  const words = agreed
    ? at === null
      ? setting.nothing
      : setting.comparedOn(dayText(at, texts), matched.length)
    : stopped
      ? setting.stopped
      : setting.off
  return (
    <SettingsScreen title={setting.title}>
      <Text color="soft">{words}</Text>
      {matched.length > 0 && (
        <View style={{ marginTop: 14 }}>
          {profile.photos.map(
            (photo, at) =>
              matched.includes(photo.id) && (
                <View
                  key={photo.id}
                  style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 76 }}
                >
                  <View style={{ width: 52, height: 52, overflow: "hidden" }}>
                    <PhotoView photo={photo} />
                  </View>
                  <Text look="item" style={{ flex: 1 }}>
                    {setting.photo(at + 1)}
                  </Text>
                  <View accessible accessibilityRole="image" accessibilityLabel={same}>
                    <FaceMatches color={colors.pine} size={26} />
                  </View>
                </View>
              ),
          )}
          <Text color="soft" style={{ fontSize: 15, lineHeight: 22, marginTop: 14 }}>
            {setting.lost}
          </Text>
        </View>
      )}
      <View style={{ flex: 1, justifyContent: "flex-end", gap: 12, marginTop: 24 }}>
        {note ?? <Problem text={problem} />}
        {canCompare(profile, passed) && (
          <MainButton
            label={agreed ? setting.again : setting.start}
            disabled={blocked}
            onPress={() => router.push("/compare-photos")}
          />
        )}
        {agreed && (
          <SecondButton
            label={setting.stop}
            disabled={blocked}
            waiting={waiting && texts.loading.saving}
            onPress={() =>
              ask(async () => {
                const exit = await stop({ payload: undefined })
                if (Exit.isSuccess(exit)) {
                  take(exit.value)
                  setStopped(true)
                }
                return problemOf(exit, texts)
              })
            }
          />
        )}
      </View>
    </SettingsScreen>
  )
}
