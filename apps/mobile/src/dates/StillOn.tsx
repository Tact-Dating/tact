import type { ChatDate, UserId } from "@tact/api"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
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
  const { startsAt, coming, place } = date
  const iAm = coming.some((id) => id === me)
  const theyAre = coming.some((id) => id !== me)
  const [title, text] = !iAm
    ? [texts.dates.stillOnFor[partOf(startsAt)], texts.dates.sameQuestion(name)]
    : theyAre
      ? [texts.dates.bothComing(name), ""]
      : [texts.dates.youAreComing, texts.dates.notAnswered(name)]
  return (
    <QuestionScreen
      background={colors.deepBurgundy}
      onClose={onClose}
      top={
        <Text
          look="huge"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ fontSize: 136, lineHeight: 140, letterSpacing: -7.5, marginLeft: -6 }}
        >
          {timeText(startsAt)}
        </Text>
      }
    >
      <Text look="huge" accessibilityRole="header">
        {title}
      </Text>
      <Text color={colors.ring} style={{ marginTop: 12, marginBottom: 32 }}>
        {[place, text].filter(Boolean).join("\n")}
      </Text>
      {iAm ? (
        <MainButton label={texts.dates.back} onPress={onClose} />
      ) : (
        <>
          <MainButton label={texts.dates.coming} disabled={!connected} onPress={onComing} />
          <LinkButton
            label={texts.dates.notComing}
            onPress={onCancel}
            style={{ alignSelf: "center", marginTop: 6 }}
          />
        </>
      )}
    </QuestionScreen>
  )
}
