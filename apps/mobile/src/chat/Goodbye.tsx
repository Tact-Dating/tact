import { type ChatDate, GoodbyeLine } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { CancelWarning } from "../dates/CancelWarning.tsx"
import type { Cancels } from "../dates/cancels.ts"
import { LeftWaiting } from "../dates/Missed.tsx"
import { QuestionScreen } from "../dates/QuestionScreen.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink, Choice, MainButton } from "../ui/Button.tsx"
import { Screen } from "../ui/Screen.tsx"
import { On } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { Bubble } from "./Bubble.tsx"
import type { Goodbye as GoodbyeWords } from "./liveChat.ts"

/** Leaving with one line, so that nobody is left waiting. */
export function SayGoodbye({
  name,
  cancels,
  onSend,
  onClose,
}: {
  name: string
  /** What it does to an agreed date. */
  cancels: Cancels
  onSend: (goodbye: GoodbyeWords) => void
  onClose: () => void
}) {
  const texts = useTexts()
  const [picked, setPicked] = useState<GoodbyeLine>("noMatch")
  return (
    <QuestionScreen surface="night" scene="night" topHeight={320} onClose={onClose}>
      <View>
        <Text look="title" accessibilityRole="header">
          {texts.goodbye.title(name)}
        </Text>
        <Text look="lead" color="soft" style={{ marginTop: 12 }}>
          {texts.goodbye.text(name)}
        </Text>
        <View accessibilityRole="radiogroup" style={{ gap: 10, marginTop: 20 }}>
          {GoodbyeLine.literals.map((line) => (
            <Choice
              key={line}
              one
              wide
              label={texts.goodbye.lines[line]}
              picked={picked === line}
              onPress={() => setPicked(line)}
            />
          ))}
        </View>
        {cancels === "oneTooMany" && <CancelWarning style={{ marginTop: 20 }} />}
      </View>
      <View style={{ gap: 8 }}>
        <MainButton
          label={texts.goodbye.send}
          onPress={() => onSend({ line: picked, warned: cancels === "oneTooMany" })}
        />
        {cancels !== "fine" && (
          <BottomLink
            label={texts.missed.cancelling.notSafe}
            onPress={() => onSend({ line: picked, notSafe: true })}
          />
        )}
        <BottomLink label={texts.goodbye.back} onPress={onClose} />
      </View>
    </QuestionScreen>
  )
}

/** The other person has left. Once this was on the screen, the chat is gone. */
export function SaidGoodbye({
  name,
  line,
  date,
  onMissed,
  onReport,
  onClose,
}: {
  name: string
  line: GoodbyeLine
  /** They left while this person was waiting for them there. */
  date: ChatDate | null
  onMissed: (id: ChatDate["id"]) => void
  onReport: () => void
  onClose: () => void
}) {
  const texts = useTexts()
  return (
    <Screen surface="night" scene="night" topHeight={360}>
      <View style={{ gap: 18 }}>
        <Text look="title" accessibilityRole="header">
          {texts.goodbye.gotTitle(name)}
        </Text>
        <On surface="white">
          <Bubble>{texts.goodbye.lines[line]}</Bubble>
        </On>
        <Text look="lead" color="soft">
          {texts.goodbye.gotText}
        </Text>
      </View>
      <View style={{ gap: 8 }}>
        <MainButton label={texts.goodbye.toPeople} onPress={onClose} />
        {date !== null && <LeftWaiting date={date} name={name} onSend={() => onMissed(date.id)} />}
        <BottomLink label={texts.report.open} onPress={onReport} />
      </View>
    </Screen>
  )
}
