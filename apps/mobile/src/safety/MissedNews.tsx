import type { Decision, MissedDate } from "@tact/api"
import { MissedAnswer, PAUSES } from "@tact/api"
import { Duration } from "effect"
import { View } from "react-native"
import { untilText } from "../chat/timeLeft.ts"
import { onDay, shortWhen, timeText } from "../dates/days.ts"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink, MainButton, SecondButton } from "../ui/Button.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { useNow } from "../useNow.ts"
import { Words } from "./Words.tsx"

/** Somebody waited for this person. They tell their side before anything follows from it. */
export function MissedQuestion({
  date: { startsAt, place },
  waiting,
  problem,
  onAnswer,
}: {
  date: MissedDate
  waiting: boolean
  problem: string | null
  onAnswer: (answer: MissedAnswer) => void
}) {
  const texts = useTexts()
  const now = useNow()
  const { title, text, answers } = texts.missed.question
  return (
    <Screen scene="window" topHeight={250}>
      <View>
        <Words
          title={title}
          lines={[text(onDay(startsAt, now, texts), timeText(startsAt), place)]}
        />
        <View style={{ gap: 10, marginTop: 22 }}>
          {MissedAnswer.literals.map((answer) => (
            <SecondButton
              key={answer}
              label={answers[answer]}
              disabled={waiting}
              onPress={() => onAnswer(answer)}
            />
          ))}
        </View>
      </View>
      <Problem text={problem} />
    </Screen>
  )
}

export function StayedSafe({ onNext }: { onNext: () => void }) {
  const { missed, safetyNews } = useTexts()
  return (
    <Screen scene="shore" topHeight={320}>
      <Words title={missed.notSafe.title} lines={[missed.notSafe.text]} />
      <MainButton label={safetyNews.gotIt} onPress={onNext} />
    </Screen>
  )
}

/** The first missed date. */
export function MissedWarning({
  decision: { missedAt, decidedAt, appeal, automatic },
  onNext,
  onAppeal,
}: {
  decision: Decision
  onNext: () => void
  onAppeal: () => void
}) {
  const texts = useTexts()
  const now = useNow()
  const { warning } = texts.missed
  return (
    <Screen scene="oneCup" topHeight={270}>
      <Words
        title={warning.title}
        lines={[
          warning.text(onDay(missedAt ?? decidedAt, now, texts)),
          warning.cancel,
          warning.next,
          automatic ? warning.automatic : warning.byPerson,
        ]}
      />
      <Read canAppeal={appeal === "possible"} onNext={onNext} onAppeal={onAppeal} />
    </Screen>
  )
}

/** Another one while the first still counts, or the rest of the pause after somebody looked at it again. */
export function MissedPause({
  decision: { pause, appeal },
  onNext,
  onAppeal,
}: {
  decision: Decision
  onNext: () => void
  onAppeal: () => void
}) {
  const texts = useTexts()
  const now = useNow()
  if (pause === null) return null
  const words = texts.missed.pause
  const ofTwo = pause.lasts <= Duration.toMillis(PAUSES.second)
  const why =
    appeal === "rejected" ? texts.safetyNews.warningStays.text : ofTwo ? words.twice : words.often
  return (
    <Screen surface="night" scene="night" topHeight={300}>
      <Words
        // It begins once they have read this.
        title={words.title(untilText(pause.until ?? now + pause.left, now, texts))}
        lines={[why, words.chats]}
      />
      <View style={{ gap: 8 }}>
        <Read canAppeal={appeal === "possible"} onNext={onNext} onAppeal={onAppeal} />
        {appeal === "possible" && (
          <Text look="small" color="soft" style={{ textAlign: "center" }}>
            {words.ifYouAsk}
          </Text>
        )}
      </View>
    </Screen>
  )
}

/** They cancelled too many dates shortly before. It has begun already, unless an appeal came between. */
export function NoDates({
  decision: { pause, appeal, cancelled },
  onNext,
  onAppeal,
}: {
  decision: Decision
  onNext: () => void
  onAppeal: () => void
}) {
  const texts = useTexts()
  const now = useNow()
  if (pause === null) return null
  const words = texts.missed.noDates
  const lines =
    appeal === "rejected"
      ? [texts.safetyNews.warningStays.text, words.stays]
      : [
          words.text,
          words.which(
            cancelled.map((at) => shortWhen(at, texts).replaceAll(" ", "\u00a0")).join("; "),
          ),
          words.stays,
          ...(appeal === "possible" ? [words.ifYouAsk] : []),
        ]
  return (
    <Screen surface="night" scene="night" topHeight={260}>
      <Words
        title={words.title(untilText(pause.until ?? now + pause.left, now, texts))}
        lines={lines}
      />
      <Read canAppeal={appeal === "possible"} onNext={onNext} onAppeal={onAppeal} />
    </Screen>
  )
}

const Read = ({
  canAppeal,
  onNext,
  onAppeal,
}: {
  canAppeal: boolean
  onNext: () => void
  onAppeal: () => void
}) => {
  const texts = useTexts()
  return (
    <View style={{ gap: 8 }}>
      <MainButton label={texts.safetyNews.gotIt} onPress={onNext} />
      {canAppeal && <BottomLink label={texts.decision.askAgain} onPress={onAppeal} />}
    </View>
  )
}
