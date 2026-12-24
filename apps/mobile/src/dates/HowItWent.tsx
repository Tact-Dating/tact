import type { DateIdea, DateOutcome, Photo } from "@tact/api"
import { useState } from "react"
import { Pressable, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton, SecondButton } from "../ui/Button.tsx"
import { Paper } from "../ui/Paper.tsx"
import { PhotoView } from "../ui/PhotoView.tsx"
import { Scene } from "../ui/Scene.tsx"
import { Text } from "../ui/Text.tsx"
import { Ideas } from "./AskDateSheet.tsx"
import { QuestionScreen } from "./QuestionScreen.tsx"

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
  const wrong = (
    <LinkButton
      label={texts.dates.feltWrong}
      onPress={onWrong}
      style={{ alignSelf: "center", marginTop: 6 }}
    />
  )

  if (why) {
    return (
      <QuestionScreen scene="window" topHeight={290} onBack={() => setWhy(false)} onClose={onClose}>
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
      </QuestionScreen>
    )
  }

  return (
    <QuestionScreen
      topHeight={312}
      top={() =>
        photo ? (
          <PhotoView photo={photo} hidden={photo.state === "blurred"} blurring={40} />
        ) : (
          <Scene name="window" />
        )
      }
      onClose={onClose}
    >
      <Question title={texts.dates.howTitle(name)} text={texts.dates.howText(name)} />
      <View>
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
    </QuestionScreen>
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
      <View>
        <MainButton
          label={idea === null ? texts.dates.planNext : texts.dates.suggest[idea]}
          onPress={() => onPlan(idea)}
        />
        <LinkButton
          label={texts.dates.back}
          onPress={onClose}
          style={{ alignSelf: "center", marginTop: 4 }}
        />
      </View>
    </QuestionScreen>
  )
}
