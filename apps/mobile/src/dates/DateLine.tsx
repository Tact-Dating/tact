import { useAtomValue } from "@effect/atom-react"
import { type ChatDate, openTimes, type UserId } from "@tact/api"
import { Pressable, StyleSheet, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Appear } from "../ui/Appear.tsx"
import { Forward } from "../ui/icons.tsx"
import { Paper } from "../ui/Paper.tsx"
import { Scene } from "../ui/Scene.tsx"
import { useSurface } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useNow } from "../useNow.ts"
import { byItselfAtom } from "./byItself.ts"
import { timeText, whenOf } from "./days.ts"
import { askedTitle, sceneOf, seedOf, titleOf } from "./looks.ts"
import { waitsFor } from "./place.ts"

/** How much of the messages it covers. */
export const LINE_ROOM = 76

/** Between the header and it. */
const TOP = 8

/** The date at the top of the chat, while its card is out of sight. It lies over the messages. */
export function DateLine({
  date,
  me,
  name,
  onOpen,
}: {
  date: ChatDate
  me: UserId | null
  name: string
  onOpen: () => void
}) {
  const texts = useTexts()
  const { ground } = useSurface()
  const now = useNow()
  const { state, askedBy, startsAt } = date
  const todo = waitsFor(date, me, now)
  // Nothing to do, and "I'm here" is still behind a tap on this, in case the phone doesn't notice.
  const weTap = useAtomValue(byItselfAtom) === "yes" && todo === "here"
  const waits = !weTap && todo
  const quiet = state === "asked" && askedBy === me
  const label = waits && { answer: texts.dates.answer, here: texts.dates.imHere }[waits]
  const times = state === "asked" ? openTimes(date, now).length : 1
  const when = whenOf(date, now, texts)
  const [title, line] =
    state !== "asked"
      ? [titleOf(date, texts), weTap ? texts.dates.weTapAt(timeText(startsAt)) : when]
      : quiet
        ? [
            askedTitle(date, me, name, texts),
            `${times > 1 ? texts.dates.severalTimes(times) : when}, ${texts.dates.unanswered}`,
          ]
        : [askedTitle(date, me, name, texts), times > 1 ? texts.dates.timesToPick(times) : when]
  return (
    <Appear y={-TOP} style={styles.place}>
      <View style={[styles.behind, { backgroundColor: ground }]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, line, label].filter(Boolean).join(", ")}
        onPress={onOpen}
        // Messages lie under it, so it never gets lighter like other buttons.
        style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}
      >
        <Paper
          surface={quiet ? "sage" : "butter"}
          seed={seedOf(date)}
          style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 7 }}
        >
          <View style={{ width: 46, height: 46, overflow: "hidden" }}>
            <Scene name={sceneOf(date)} />
          </View>
          <View style={{ flex: 1 }}>
            <Text look="heading" numberOfLines={1} style={{ fontSize: 20, lineHeight: 25 }}>
              {title}
            </Text>
            <Text numberOfLines={1} style={{ fontSize: 15, lineHeight: 21 }}>
              {line}
            </Text>
          </View>
          {label ? (
            <View
              style={{
                minHeight: 38,
                justifyContent: "center",
                marginRight: 4,
                paddingHorizontal: 16,
                borderRadius: 19,
                backgroundColor: colors.pine,
              }}
            >
              <Text look="label" color={colors.white} style={{ fontSize: 15 }}>
                {label}
              </Text>
            </View>
          ) : (
            // The line needs all the room.
            !weTap && (
              <View style={{ marginRight: 8 }}>
                <Forward />
              </View>
            )
          )}
        </Paper>
      </Pressable>
    </Appear>
  )
}

const styles = StyleSheet.create({
  place: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1,
    paddingTop: TOP,
    paddingHorizontal: 12,
    pointerEvents: "box-none",
  },
  // What scrolls away ends under the paper, and doesn't come out again above it.
  behind: {
    position: "absolute",
    top: -TOP,
    left: 0,
    right: 0,
    height: 2 * TOP + 30,
    pointerEvents: "none",
  },
})
