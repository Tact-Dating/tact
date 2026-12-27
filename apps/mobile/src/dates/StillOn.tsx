import type { ChatDate, UserId } from "@tact/api"
import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink, MainButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import { useNow } from "../useNow.ts"
import { stillOnTitle, timeText } from "./days.ts"
import { QuestionScreen } from "./QuestionScreen.tsx"

/** On the day, or the evening before. Whoever can't come says so here, instead of not coming. */
export function StillOn({
  date,
  me,
  name,
  onComing,
  onCancel,
  onClose,
}: {
  date: ChatDate
  me: UserId | null
  name: string
  onComing: () => void
  onCancel: () => void
  onClose: () => void
}) {
  const texts = useTexts()
  const now = useNow()
  const { startsAt, coming, idea, place } = date
  const iAm = coming.some((id) => id === me)
  const theyAre = coming.some((id) => id !== me)
  const { dates } = texts
  const time = timeText(startsAt)
  const at = (what: string) => `${[what, place].filter(Boolean).join(", ")}.`
  const what = at(dates.what(idea && dates.ideas[idea], name, time))
  // Coming together with the hour, so that nobody has to look it up in the chat.
  const [title, text] = !iAm
    ? [stillOnTitle(startsAt, now, texts), `${what} ${dates.sameQuestion(name)}`]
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
        <View style={{ gap: 8 }}>
          <MainButton label={texts.dates.coming} onPress={onComing} />
          <BottomLink label={texts.dates.notComing} onPress={onCancel} />
        </View>
      )}
    </QuestionScreen>
  )
}
