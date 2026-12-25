import { GoodbyeLine } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { QuestionScreen } from "../dates/QuestionScreen.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { Choice, LinkButton, MainButton } from "../ui/Button.tsx"
import { Screen } from "../ui/Screen.tsx"
import { On } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { Bubble } from "./Bubble.tsx"

/** Leaving with one line, so that nobody is left waiting. */
export function SayGoodbye({
  name,
  sending,
  onSend,
  onClose,
}: {
  name: string
  sending: boolean
  onSend: (line: GoodbyeLine) => void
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
      </View>
      <View>
        <MainButton
          label={texts.goodbye.send}
          waiting={sending && texts.loading.sending}
          onPress={() => onSend(picked)}
        />
        <LinkButton
          label={texts.goodbye.back}
          onPress={onClose}
          style={{ alignSelf: "center", marginTop: 4 }}
        />
      </View>
    </QuestionScreen>
  )
}

/** The other person has left. Once this was on the screen, the chat is gone. */
export function SaidGoodbye({
  name,
  line,
  onReport,
  onClose,
}: {
  name: string
  line: GoodbyeLine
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
      <View>
        <MainButton label={texts.goodbye.toPeople} onPress={onClose} />
        <LinkButton
          label={texts.report.open}
          onPress={onReport}
          style={{ alignSelf: "center", marginTop: 4 }}
        />
      </View>
    </Screen>
  )
}
