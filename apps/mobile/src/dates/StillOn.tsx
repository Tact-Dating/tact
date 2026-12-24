import type { ChatDate, UserId } from "@tact/api"
import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import { partOf, timeText } from "./days.ts"
import { QuestionScreen } from "./QuestionScreen.tsx"

/** On the day. Whoever can't come says so here, instead of not coming. */
export function StillOn({
  date,
  me,
  name,
  connected,
  onComing,
  onCancel,
  onClose,
}: {
  date: ChatDate
  me: UserId | null
  name: string
  connected: boolean
  onComing: () => void
  onCancel: () => void
  onClose: () => void
}) {
  const texts = useTexts()
  const { startsAt, coming, idea, place } = date
  const iAm = coming.some((id) => id === me)
  const theyAre = coming.some((id) => id !== me)
  const { dates } = texts
  const time = timeText(startsAt)
  const at = (what: string) => `${[what, place].filter(Boolean).join(", ")}.`
  const what = at(dates.what(idea && dates.ideas[idea], name, time))
  // Coming together with the hour, so that nobody has to look it up in the chat.
  const [title, text] = !iAm
    ? [dates.stillOnFor[partOf(startsAt)], `${what} ${dates.sameQuestion(name)}`]
    : theyAre
      ? [dates.bothComing(name), `${at(time)} ${dates.enjoy}`]
      : [dates.youAreComing, `${what} ${dates.notAnswered(name)}`]
  return (
    <QuestionScreen scene="sunrise" topHeight={400} onClose={onClose}>
      <View>
        <Text look="huge" accessibilityRole="header">
          {title}
        </Text>
        <Text look="lead" color="soft" style={{ marginTop: 14 }}>
          {text}
        </Text>
      </View>
      {iAm ? (
        <MainButton label={texts.dates.back} onPress={onClose} />
      ) : (
        <View>
          <MainButton label={texts.dates.coming} disabled={!connected} onPress={onComing} />
          <LinkButton
            label={texts.dates.notComing}
            onPress={onCancel}
            style={{ alignSelf: "center", marginTop: 4 }}
          />
        </View>
      )}
    </QuestionScreen>
  )
}
