import { type ChatDate, openTimes } from "@tact/api"
import { Pressable, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, SmallButton } from "../ui/Button.tsx"
import { useSurface } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { useNow } from "../useNow.ts"
import { longWhen, shortDay, timeText } from "./days.ts"

/** The times that someone offered, next to each other. With `onPick` they are buttons. */
export function OfferedTimes({
  times,
  onPick,
}: {
  times: ReadonlyArray<number>
  onPick?: (startsAt: number) => void
}) {
  const texts = useTexts()
  const now = useNow()
  const { main, tile } = useSurface()
  const color = onPick ? "onMain" : "text"
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {times.map((at) => (
        <Pressable
          key={at}
          accessible
          accessibilityRole={onPick ? "button" : "text"}
          accessibilityLabel={longWhen(at, now, texts)}
          disabled={onPick === undefined}
          onPress={() => onPick?.(at)}
          style={({ pressed }) => ({
            flexGrow: 1,
            flexBasis: 0,
            minWidth: 0,
            height: 66,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 16,
            backgroundColor: onPick ? main : tile,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Text look="label" color={color} style={{ fontSize: 14, lineHeight: 18 }}>
            {shortDay(at, texts)}
          </Text>
          <Text look="heading" color={color} style={{ marginTop: -3 }}>
            {timeText(at)}
          </Text>
        </Pressable>
      ))}
    </View>
  )
}

/** Everything that someone can say when they are asked out. */
export function Answering({
  date,
  onAnswer,
  onSuggest,
}: {
  date: ChatDate
  /** With a yes, which of the times it is. */
  onAnswer: (startsAt: number | null) => void
  /** Null while they can't ask for a date themselves. */
  onSuggest: (() => void) | null
}) {
  const { dates } = useTexts()
  const times = openTimes(date, useNow())
  const [only] = times
  return (
    <View style={{ gap: 10 }}>
      {times.length > 1 ? (
        <>
          <Text style={{ fontSize: 15, lineHeight: 21 }}>
            {date.instead ? `${dates.pickTime} ${dates.replaces}` : dates.pickTime}
          </Text>
          <OfferedTimes times={times} onPick={onAnswer} />
        </>
      ) : (
        <SmallButton label={dates.yes} onPress={() => only !== undefined && onAnswer(only)} />
      )}
      {onSuggest && <SmallButton main={false} label={dates.anotherTime} onPress={onSuggest} />}
      <LinkButton
        label={dates.no}
        onPress={() => onAnswer(null)}
        style={{ alignSelf: "center", marginVertical: -4 }}
      />
    </View>
  )
}
