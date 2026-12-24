import { useAtomSet } from "@effect/atom-react"
import { SeenBy } from "@tact/api"
import type { ReactNode } from "react"
import { Pressable, View } from "react-native"
import { useAhead } from "../ahead.ts"
import { profileAtom, SEEN_BY_KEY, seenByAhead, seenByAtom, TactApi } from "../api.ts"
import { useTexts } from "../texts/useTexts.ts"
import { PhotoView } from "../ui/PhotoView.tsx"
import { PortraitLines } from "../ui/Portrait.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { WhileLoading } from "../ui/WhileLoading.tsx"
import { useLoaded } from "../useLoaded.ts"

export default function WhoSeesYou() {
  const texts = useTexts()
  const seen = useLoaded(seenByAtom)
  const { value: profile } = useLoaded(profileAtom)
  const save = useAtomSet(TactApi.mutation("SetSeenBy"), { mode: "promiseExit" })
  const change = useAhead(seenByAhead)
  const main = profile?.photos[0]

  const pictures: Record<SeenBy, ReactNode> = {
    everyone: main ? <PhotoView photo={main} /> : <PortraitLines width={62} />,
    withoutPhotos: <PortraitLines width={62} />,
    nobody: null,
  }
  return (
    <SettingsScreen title={texts.seenBy.title}>
      {!seen.failed && (
        <View accessibilityRole="radiogroup" style={{ gap: 12, marginTop: 10 }}>
          {SeenBy.literals.map((seenBy) => {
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
                  change(
                    () => seenBy,
                    () => save({ payload: { seenBy }, reactivityKeys: [SEEN_BY_KEY] }),
                  )
                }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 16,
                  padding: 18,
                  borderWidth: 1,
                  borderRadius: 22,
                  borderColor: picked ? colors.burgundyLine : colors.choiceLine,
                  backgroundColor: picked ? colors.burgundy : colors.field,
                }}
              >
                <View
                  style={{
                    width: 72,
                    height: 92,
                    borderRadius: 14,
                    overflow: "hidden",
                    alignItems: "center",
                    justifyContent: "center",
                    ...(pictures[seenBy] === null
                      ? { borderWidth: 2, borderStyle: "dashed", borderColor: colors.faint }
                      : { backgroundColor: colors.deepBurgundy }),
                  }}
                >
                  {pictures[seenBy]}
                </View>
                <View style={{ flex: 1, gap: 5 }}>
                  <Text look="step" style={{ fontSize: 24, lineHeight: 28 }}>
                    {title}
                  </Text>
                  <Text look="small" color={colors.soft}>
                    {text}
                  </Text>
                </View>
              </Pressable>
            )
          })}
        </View>
      )}
      {seen.value === undefined && <WhileLoading loaded={seen} />}
    </SettingsScreen>
  )
}
