import type { DateOutcome, Photo } from "@tact/api"
import { useState } from "react"
import { Image, useWindowDimensions, View } from "react-native"
import { SERVER_URL } from "../server.ts"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton, SecondButton } from "../ui/Button.tsx"
import { Shade } from "../ui/Shade.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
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
  const { height } = useWindowDimensions()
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
      <QuestionScreen background={colors.ground} onBack={() => setWhy(false)} onClose={onClose}>
        <Question title={texts.dates.whyTitle} text={texts.dates.onlyWe(name)} />
        {REASONS.map((reason) => (
          <SecondButton
            key={reason}
            label={texts.dates.outcomes[reason]}
            disabled={waiting}
            onPress={() => onSay(reason)}
            style={{ marginTop: 12 }}
          />
        ))}
        {wrong}
      </QuestionScreen>
    )
  }

  const size = height * 0.6
  return (
    <QuestionScreen
      background={colors.ground}
      onClose={onClose}
      behind={
        photo && (
          <View
            accessible={false}
            style={{ position: "absolute", top: 0, left: 0, right: 0, height: size }}
          >
            <Image
              source={{ uri: `${SERVER_URL}${photo.path}` }}
              resizeMode="cover"
              blurRadius={photo.state === "blurred" ? 40 : 0}
              style={{ width: "100%", height: "100%" }}
            />
            <Shade edge="top" height={110} />
            <Shade edge="bottom" height={size * 0.6} />
          </View>
        )
      }
    >
      <Question title={texts.dates.howTitle} text={texts.dates.onlyWe(name)} />
      <MainButton
        label={texts.dates.outcomes.liked}
        disabled={waiting}
        onPress={() => onSay("liked")}
        style={{ marginTop: 12 }}
      />
      <SecondButton
        label={texts.dates.outcomes.notForMe}
        disabled={waiting}
        onPress={() => onSay("notForMe")}
        style={{ marginTop: 12 }}
      />
      <SecondButton
        label={texts.dates.itDidNot}
        disabled={waiting}
        onPress={() => setWhy(true)}
        style={{ marginTop: 12 }}
      />
      {wrong}
    </QuestionScreen>
  )
}

const Question = ({ title, text }: { title: string; text: string }) => (
  <>
    <Text look="huge" accessibilityRole="header">
      {title}
    </Text>
    <Text color={colors.soft} style={{ marginTop: 10, marginBottom: 16 }}>
      {text}
    </Text>
  </>
)

/** Both said that they liked it. The only way to learn anything about the other's answer. */
export function BothLiked({ onPlan, onClose }: { onPlan: () => void; onClose: () => void }) {
  const texts = useTexts()
  return (
    <QuestionScreen
      background={colors.deepBurgundy}
      onClose={onClose}
      top={
        <Image
          accessible={false}
          source={require("../../assets/hands.png")}
          resizeMode="contain"
          style={{ width: "100%", height: 260, marginTop: 60 }}
        />
      }
    >
      <Text look="huge" accessibilityRole="header">
        {texts.dates.bothLiked}
      </Text>
      <Text color={colors.soft} style={{ marginTop: 12, marginBottom: 32 }}>
        {texts.dates.bothLikedText}
      </Text>
      <MainButton label={texts.dates.planNext} onPress={onPlan} />
      <LinkButton
        label={texts.dates.back}
        onPress={onClose}
        style={{ alignSelf: "center", marginTop: 6 }}
      />
    </QuestionScreen>
  )
}
