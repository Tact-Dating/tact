import { useAtomValue } from "@effect/atom-react"
import type { ChatDate, UserId } from "@tact/api"
import { Pressable, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Appear } from "../ui/Appear.tsx"
import { Forward } from "../ui/icons.tsx"
import { Paper } from "../ui/Paper.tsx"
import { Scene } from "../ui/Scene.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useNow } from "../useNow.ts"
import { byItselfAtom } from "./byItself.ts"
import { longWhen, timeText } from "./days.ts"
import { sceneOf, titleOf } from "./looks.ts"
import { waitsFor } from "./place.ts"

/** How much of the messages it covers. */
export const LINE_ROOM = 76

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
  const now = useNow()
  const { state, askedBy, startsAt } = date
  const todo = waitsFor(date, me, now)
  // Nothing to do, and "I'm here" is still behind a tap on this, in case the phone doesn't notice.
  const weTap = useAtomValue(byItselfAtom) === "yes" && todo === "here"
  const waits = !weTap && todo
  const quiet = state === "asked" && askedBy === me
  const label = waits && { answer: texts.dates.answer, here: texts.dates.imHere }[waits]
  const when = longWhen(startsAt, now, texts)
  const [title, line] =
    state !== "asked"
      ? [titleOf(date, texts), weTap ? texts.dates.weTapAt(timeText(startsAt)) : when]
      : quiet
        ? [texts.dates.youAsk(name), `${when}, ${texts.dates.unanswered}`]
        : [texts.dates.theyAsk(name), when]
  return (
    <Appear y={-8} style={{ position: "absolute", top: 8, left: 12, right: 12, zIndex: 1 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, line, label].filter(Boolean).join(", ")}
        onPress={onOpen}
        style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
      >
        <Paper
          surface={quiet ? "sage" : "butter"}
          seed={(startsAt / 3_600_000) % 50}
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
