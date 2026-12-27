import { type ChatDate, canSayMissed, type Spot } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink, MainButton, SecondButton } from "../ui/Button.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Text } from "../ui/Text.tsx"
import { useNow } from "../useNow.ts"
import { NotHere } from "./Arriving.tsx"
import { QuestionScreen } from "./QuestionScreen.tsx"
import { useImHere } from "./useImHere.ts"

/** They came, and have waited for a while. */
export function Alone({
  spot,
  name,
  onSend,
  onClose,
}: {
  spot: Spot
  name: string
  onSend: () => void
  onClose: () => void
}) {
  const { dates, missed } = useTexts()
  const [sending, setSending] = useState(false)
  return (
    <>
      <QuestionScreen scene="oneCup" topHeight={400} onClose={onClose}>
        <View>
          <Text look="title" accessibilityRole="header">
            {dates.notHereYet(name)}
          </Text>
          <Text look="lead" color="soft" style={{ marginTop: 12 }}>
            {missed.alone(name)}
          </Text>
        </View>
        <View style={{ gap: 10 }}>
          <MainButton label={missed.keepWaiting} onPress={onClose} />
          <SecondButton label={dates.outcomes.theyDidNotCome} onPress={() => setSending(true)} />
        </View>
      </QuestionScreen>
      {sending && (
        <BeforeSending spot={spot} name={name} onSend={onSend} onClose={() => setSending(false)} />
      )}
    </>
  )
}

/** The phone looks once more where they are, so that nobody says it from home. */
function BeforeSending({
  spot,
  name,
  onSend,
  onClose,
}: {
  spot: Spot
  name: string
  onSend: () => void
  onClose: () => void
}) {
  const { dates, missed } = useTexts()
  const { looking, problem, tap } = useImHere(spot, onSend)
  const { title, text, send } = missed.before
  return (
    <BottomSheet close={missed.keepWaiting} onClose={onClose}>
      <Text look="step" accessibilityRole="header">
        {title}
      </Text>
      <Text color="soft" style={{ marginBottom: 14 }}>
        {text(name)}
      </Text>
      {problem !== null && !looking && <NotHere problem={problem} />}
      <MainButton
        label={send}
        waiting={looking && dates.looking}
        onPress={() => void tap()}
        style={{ marginTop: 8 }}
      />
    </BottomSheet>
  )
}

/** Under the last line of someone who left while this person was waiting for them. */
export function LeftWaiting({
  date,
  name,
  onSend,
}: {
  date: ChatDate
  name: string
  onSend: () => void
}) {
  const { dates } = useTexts()
  const now = useNow()
  const [sending, setSending] = useState(false)
  if (date.waiting === null || date.spot === null) return null
  if (!canSayMissed(date, date.waiting.by, now)) return null
  return (
    <>
      <BottomLink label={dates.outcomes.theyDidNotCome} onPress={() => setSending(true)} />
      {sending && (
        <BeforeSending
          spot={date.spot}
          name={name}
          onSend={onSend}
          onClose={() => setSending(false)}
        />
      )}
    </>
  )
}
