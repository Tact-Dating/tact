import { useAtomValue } from "@effect/atom-react"
import { SeenBy } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import type { ReactNode } from "react"
import { Pressable, View } from "react-native"
import { profileAtom, seenByAhead, seenByAtom } from "../api.ts"
import { hidesMore } from "../offline/actions.ts"
import { WaitsNote } from "../offline/Notes.tsx"
import { useSendBehind, useWaiting } from "../offline/outbox.ts"
import { useAway } from "../offline/useReach.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Frame } from "../ui/Paper.tsx"
import { Nobody } from "../ui/Person.tsx"
import { PhotoView } from "../ui/PhotoView.tsx"
import { Scene } from "../ui/Scene.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { On } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { WhileLoading } from "../ui/WhileLoading.tsx"
import { useLoaded } from "../useLoaded.ts"

export default function WhoSeesYou() {
  const texts = useTexts()
  const seen = useLoaded(seenByAtom)
  const { value: profile } = useLoaded(profileAtom)
  const send = useSendBehind()
  const waiting = useWaiting("SetSeenBy")
  const away = useAway()
  const known = AsyncResult.getOrElse(useAtomValue(seenByAhead.server), () => null)
  const main = profile?.photos[0]

  const pictures: Record<SeenBy, ReactNode> = {
    everyone: main ? <PhotoView photo={main} /> : <Nobody color={colors.toCome} />,
    withoutPhotos: <Scene name="shore" />,
    nobody: <Scene name="night" />,
  }
  return (
    <SettingsScreen title={texts.seenBy.title}>
      {!seen.failed && (
        <View accessibilityRole="radiogroup" style={{ gap: 12, marginTop: 10 }}>
          {SeenBy.literals.map((seenBy, at) => {
            const picked = seen.value === seenBy
            const { title, text } = texts.seenBy.options[seenBy]
            return (
              <Pressable
                key={seenBy}
                accessibilityRole="radio"
                accessibilityState={{ checked: picked }}
                aria-checked={picked}
                disabled={seen.value === undefined}
                onPress={() => {
                  if (picked) return
                  void send({ _tag: "SetSeenBy", seenBy })
                }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 16,
                  padding: 16,
                  borderRadius: 18,
                  backgroundColor: picked ? colors.pine : colors.mint,
                }}
              >
                <On surface={picked ? "pine" : "mint"}>
                  <Frame
                    seed={at * 4 + 2}
                    tilt={at % 2 === 0 ? -2 : 1.5}
                    border={6}
                    style={{ width: 84, height: 98 }}
                  >
                    {pictures[seenBy]}
                  </Frame>
                  <View style={{ flex: 1, gap: 5 }}>
                    <Text look="heading">{title}</Text>
                    <Text style={{ fontSize: 15, lineHeight: 21 }}>{text}</Text>
                    {away !== null && waiting?.seenBy === seenBy && (
                      <WaitsNote
                        color={colors.butter}
                        strong
                        text={[
                          texts.offline.starts[away],
                          ...(known !== null && hidesMore(seenBy, known)
                            ? [texts.offline.stillSeen]
                            : []),
                        ].join(" ")}
                        style={{ marginTop: 3 }}
                      />
                    )}
                  </View>
                </On>
              </Pressable>
            )
          })}
          <Text color="soft" style={{ marginTop: 6, fontSize: 15, lineHeight: 21 }}>
            {texts.seenBy.blocked}
          </Text>
        </View>
      )}
      {seen.value === undefined && <WhileLoading loaded={seen} />}
    </SettingsScreen>
  )
}
