import { useAtom, useAtomValue } from "@effect/atom-react"
import { AsyncResult } from "effect/reactivity"
import { Redirect, useRouter } from "expo-router"
import { View } from "react-native"
import { problemIn } from "../account/problems.ts"
import { profileAtom } from "../api.ts"
import { canCompareAtom, stopAtom } from "../compare/atoms.ts"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { dayText } from "../texts/dayText.ts"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton, SecondButton } from "../ui/Button.tsx"
import { FaceMatches } from "../ui/icons.tsx"
import { PhotoView } from "../ui/PhotoView.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useLoaded } from "../useLoaded.ts"

/** Which of the own photos match, and the way to stop it. */
export default function PhotoMatches() {
  const router = useRouter()
  const texts = useTexts()
  const { value: profile } = useLoaded(profileAtom)
  const canCompare = useAtomValue(canCompareAtom)
  const [stopped, stop] = useAtom(stopAtom)
  const { blocked, note } = useNeedsInternet()
  if (profile === undefined) return null
  if (profile.matches === null) return <Redirect href="/settings" />
  const { setting, matches: same } = texts.compare
  const { agreed, photos: matched, at } = profile.matches
  const words = agreed
    ? at === null
      ? setting.nothing
      : setting.comparedOn(dayText(at, texts), matched.length)
    : AsyncResult.isSuccess(stopped)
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
        {note ?? <Problem text={problemIn(stopped, texts)} />}
        {canCompare && (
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
            waiting={stopped.waiting && texts.loading.saving}
            onPress={() => stop()}
          />
        )}
      </View>
    </SettingsScreen>
  )
}
