import type { ChatDate, UserId } from "@tact/api"
import type { ReactNode } from "react"
import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton, SecondButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, fonts } from "../ui/theme.ts"
import { useNow } from "../useNow.ts"
import { longWhen, shortDay, timeText } from "./days.ts"

export interface DateActions {
  readonly onAnswer: (yes: boolean) => void
  readonly onTakeBack: () => void
  /** Opens the sheet, with what they asked before or for another date. */
  readonly onAsk: () => void
  readonly onDetails: () => void
}

/** Where a date stands between the messages. */
export function DateCard({
  date,
  me,
  name,
  connected,
  onAnswer,
  onTakeBack,
  onAsk,
  onDetails,
}: DateActions & { date: ChatDate; me: UserId | null; name: string; connected: boolean }) {
  const texts = useTexts()
  const now = useNow()
  const { state, startsAt, idea, place } = date
  const button = { flexGrow: 1, minHeight: 48, paddingHorizontal: 14 } as const

  if (state === "declined" || state === "cancelled") {
    const mine = date.endedBy === me
    const line = {
      declined: mine ? texts.dates.youSaidNo : texts.dates.theySaidNo(name),
      cancelled: mine ? texts.dates.youCancelled : texts.dates.theyCancelled(name),
    }[state]
    return (
      <Text look="small" color={colors.quiet} style={{ textAlign: "center", paddingVertical: 8 }}>
        {line}
      </Text>
    )
  }

  if (state === "agreed" && date.bothLiked) {
    return (
      <Card>
        <Text look="step">{texts.dates.bothLiked}</Text>
        <Text style={{ marginTop: 6, marginBottom: 18 }}>{texts.dates.bothLikedText}</Text>
        <MainButton label={texts.dates.planNext} onPress={onAsk} style={button} />
      </Card>
    )
  }

  if (state === "agreed") {
    const what = [idea && texts.dates.ideas[idea], place].filter(Boolean).join(", ")
    return (
      <Card>
        <Text look="label" style={{ fontSize: 15 }}>
          {texts.dates.itsADate}
        </Text>
        <Text
          style={{
            fontFamily: fonts.title,
            fontSize: 58,
            lineHeight: 62,
            letterSpacing: -2.3,
            fontVariant: ["lining-nums"],
            marginTop: 8,
            marginBottom: 14,
          }}
        >
          {`${shortDay(startsAt, texts)}\n${timeText(startsAt)}`}
        </Text>
        {what !== "" && <Text style={{ marginBottom: 16 }}>{what}</Text>}
        <SecondButton label={texts.dates.details} onPress={onDetails} style={button} />
      </Card>
    )
  }

  const mine = date.askedBy === me
  // Without one of the four ideas, their own words are the title.
  const title = idea === null ? place || texts.dates.justMeet : texts.dates.ideas[idea]
  return (
    <Card quiet={mine}>
      <Text look="label" style={{ fontSize: 15 }}>
        {mine ? texts.dates.youAsk(name) : texts.dates.theyAsk(name)}
      </Text>
      <Text look="step" style={{ marginTop: 4, marginBottom: 8 }}>
        {title}
      </Text>
      <Text>{longWhen(startsAt, now, texts)}</Text>
      {idea !== null && place !== "" && <Text>{place}</Text>}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 18 }}>
        {mine ? (
          <>
            <LinkButton
              label={texts.dates.takeBack}
              disabled={!connected}
              onPress={onTakeBack}
              style={{ flexGrow: 1, alignItems: "center" }}
            />
            <SecondButton label={texts.dates.change} onPress={onAsk} style={button} />
          </>
        ) : (
          <>
            <SecondButton
              label={texts.dates.no}
              disabled={!connected}
              onPress={() => onAnswer(false)}
              style={button}
            />
            <MainButton
              label={texts.dates.yes}
              disabled={!connected}
              onPress={() => onAnswer(true)}
              style={button}
            />
          </>
        )}
      </View>
    </Card>
  )
}

const Card = ({ quiet = false, children }: { quiet?: boolean; children: ReactNode }) => (
  <View
    style={{
      marginVertical: 8,
      paddingHorizontal: 22,
      paddingVertical: 22,
      borderRadius: 24,
      backgroundColor: quiet ? colors.notice : colors.burgundy,
    }}
  >
    {children}
  </View>
)
