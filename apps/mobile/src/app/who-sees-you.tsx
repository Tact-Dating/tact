import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import { SeenBy } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import type { ReactNode } from "react"
import { Image, Pressable, View } from "react-native"
import { problemOf } from "../account/problems.ts"
import { profileAtom, SEEN_BY_KEY, seenByAtom, TactApi } from "../api.ts"
import { SERVER_URL } from "../server.ts"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton } from "../ui/Button.tsx"
import { PortraitLines } from "../ui/Portrait.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"

export default function WhoSeesYou() {
  const texts = useTexts()
  const result = useAtomValue(seenByAtom)
  const refresh = useAtomRefresh(seenByAtom)
  const profile = useAtomValue(profileAtom)
  const save = useAtomSet(TactApi.mutation("SetSeenBy"), { mode: "promiseExit" })
  const { waiting, problem, ask } = useAsk()
  const main = AsyncResult.isSuccess(profile) ? profile.value.photos[0] : undefined

  const pictures: Record<SeenBy, ReactNode> = {
    everyone: main ? (
      <Image
        accessible={false}
        source={{ uri: `${SERVER_URL}${main.path}` }}
        resizeMode="cover"
        style={{ width: 72, height: 92 }}
      />
    ) : (
      <PortraitLines width={62} />
    ),
    withoutPhotos: <PortraitLines width={62} />,
    nobody: null,
  }
  return (
    <SettingsScreen title={texts.seenBy.title}>
      {AsyncResult.isSuccess(result) ? (
        <View accessibilityRole="radiogroup" style={{ gap: 12, marginTop: 10 }}>
          {SeenBy.literals.map((seenBy) => {
            const picked = result.value === seenBy
            const { title, text } = texts.seenBy.options[seenBy]
            return (
              <Pressable
                key={seenBy}
                accessibilityRole="radio"
                accessibilityState={{ checked: picked }}
                aria-checked={picked}
                disabled={waiting}
                onPress={() =>
                  ask(async () =>
                    problemOf(
                      await save({ payload: { seenBy }, reactivityKeys: [SEEN_BY_KEY] }),
                      texts,
                    ),
                  )
                }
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
          <Problem text={problem} />
        </View>
      ) : (
        AsyncResult.isFailure(result) && (
          <View style={{ alignItems: "flex-start" }}>
            <Text color={colors.quiet}>{texts.common.unreachable}</Text>
            <LinkButton
              label={texts.common.tryAgain}
              onPress={refresh}
              style={{ marginLeft: -8 }}
            />
          </View>
        )
      )}
    </SettingsScreen>
  )
}
