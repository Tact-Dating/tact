import type { DateIdea, DateOutcome, Photo } from "@tact/api"
import { useState } from "react"
import { Pressable, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink, MainButton, SecondButton } from "../ui/Button.tsx"
import { CoverScreen } from "../ui/CoverScreen.tsx"
import { Paper } from "../ui/Paper.tsx"
import { PhotoView } from "../ui/PhotoView.tsx"
import { Scene } from "../ui/Scene.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Slides } from "../ui/Slides.tsx"
import { Text } from "../ui/Text.tsx"
import { Ideas } from "./AskDateSheet.tsx"
import { QuestionScreen } from "./QuestionScreen.tsx"

const ORDER = ["how", "why"] as const
const REASONS = ["moved", "cancelledTogether", "iCouldNot", "theyDidNotCome"] as const

/** After the date. The other person gets the same question, and never this answer. */
export function HowItWent({
  name,
  photo,
  waiting,
  onSay,
  onWrong,
  onClose,
}: {
  name: string
  photo: Photo | null | undefined
  /** An answer is on its way, or there is no connection. */
  waiting: boolean
  onSay: (outcome: DateOutcome) => void
  /** Leads to blocking and reporting. */
  onWrong: () => void
  onClose: () => void
}) {
  const texts = useTexts()
  const [why, setWhy] = useState(false)
  const wrong = <BottomLink label={texts.dates.feltWrong} onPress={onWrong} />

  const goBack = () => (why ? setWhy(false) : onClose())
  return (
    <CoverScreen onBack={goBack}>
      <Slides order={ORDER} at={why ? "why" : "how"}>
        {why ? (
          <Screen scene="window" topHeight={290} onBack={goBack}>
            <View>
              <Question title={texts.dates.whyTitle} text={texts.dates.onlyWe(name)} />
              <View style={{ gap: 10, marginTop: 20 }}>
                {REASONS.map((reason) => (
                  <SecondButton
                    key={reason}
                    label={texts.dates.outcomes[reason]}
                    disabled={waiting}
                    onPress={() => onSay(reason)}
                  />
                ))}
              </View>
            </View>
            {wrong}
          </Screen>
        ) : (
          <Screen
            topHeight={312}
            top={() =>
              photo ? (
                <PhotoView photo={photo} hidden={photo.state === "blurred"} blurring={40} />
              ) : (
                <Scene name="window" />
              )
            }
            onBack={goBack}
          >
            <Question title={texts.dates.howTitle(name)} text={texts.dates.howText(name)} />
            <View style={{ gap: 8 }}>
              <View style={{ gap: 12 }}>
                <Answer
                  {...texts.dates.yesAgain}
                  seed={2}
                  disabled={waiting}
                  onPress={() => onSay("liked")}
                />
                <Answer
                  {...texts.dates.notAgain}
                  seed={5}
                  disabled={waiting}
                  onPress={() => onSay("notForMe")}
                />
                <Answer
                  {...texts.dates.itDidNot}
                  seed={8}
                  disabled={waiting}
                  onPress={() => setWhy(true)}
                />
              </View>
              {wrong}
            </View>
          </Screen>
        )}
      </Slides>
    </CoverScreen>
  )
}

const Question = ({ title, text }: { title: string; text: string }) => (
  <View>
    <Text look="title" accessibilityRole="header">
      {title}
    </Text>
    <Text look="lead" color="soft" style={{ marginTop: 12 }}>
      {text}
    </Text>
  </View>
)

/** One of the answers, and what happens after it. */
const Answer = ({
  title,
  text,
  seed,
  disabled,
  onPress,
}: {
  title: string
  text: string
  seed: number
  disabled: boolean
  onPress: () => void
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityState={{ disabled }}
    disabled={disabled}
    onPress={onPress}
    style={({ pressed }) => ({ opacity: disabled ? 0.55 : pressed ? 0.7 : 1 })}
  >
    <Paper surface="paper" seed={seed} style={{ paddingVertical: 13, paddingHorizontal: 20 }}>
      <Text look="strong">{title}</Text>
      <Text color="soft" style={{ fontSize: 15, lineHeight: 21, marginTop: 2 }}>
        {text}
      </Text>
    </Paper>
  </Pressable>
)

/** Both said that they liked it. The only way to learn anything about the other's answer. */
export function BothLiked({
  onPlan,
  onClose,
}: {
  onPlan: (idea: DateIdea | null) => void
  onClose: () => void
}) {
  const texts = useTexts()
  const [idea, setIdea] = useState<DateIdea | null>(null)
  return (
    <QuestionScreen surface="butter" scene="couple" topHeight={350} onClose={onClose}>
      <View>
        <Question title={texts.dates.bothLiked} text={texts.dates.bothLikedText} />
        <Text look="item" style={{ marginTop: 18, marginBottom: 8 }}>
          {texts.dates.nextTime}
        </Text>
        <Ideas picked={idea} onPick={setIdea} />
      </View>
      <View style={{ gap: 8 }}>
        <MainButton
          label={idea === null ? texts.dates.planNext : texts.dates.suggest[idea]}
          onPress={() => onPlan(idea)}
        />
        <BottomLink label={texts.dates.back} onPress={onClose} />
      </View>
    </QuestionScreen>
  )
}
