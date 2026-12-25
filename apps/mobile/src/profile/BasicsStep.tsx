import {
  COMMON_LANGUAGES,
  Drinking,
  HEIGHT,
  MAX_LANGUAGES,
  type SpokenLanguage as Spoken,
  SpokenLanguage,
} from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { Choice, LinkButton, MainButton, MoreChoices } from "../ui/Button.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Slider } from "../ui/Slider.tsx"
import { Sticker, signSticker } from "../ui/Sticker.tsx"
import { Text } from "../ui/Text.tsx"
import { StepScreen } from "./StepScreen.tsx"
import { spokenLanguageNames } from "./spokenLanguages.ts"
import type { StepProps } from "./steps.ts"

const line = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
} as const
const choices = { flexDirection: "row", flexWrap: "wrap", gap: 8 } as const

export function BasicsStep({ profile, progress, onBack, onDone, onTakenBack }: StepProps) {
  const { details, sign } = profile
  const texts = useTexts()
  const language = useLanguage()
  const [languages, setLanguages] = useState<ReadonlyArray<Spoken>>(
    // Most people speak the one that they use the app in.
    progress && details.languages.length === 0 ? [language] : details.languages,
  )
  const [showsAll, setShowsAll] = useState(false)
  /** These stay on the screen, so that taking one back doesn't make it vanish. */
  const [stay, setStay] = useState(languages)
  const [drinking, setDrinking] = useState(details.drinking)
  const [height, setHeight] = useState(details.height)
  const [showsSign, setShowsSign] = useState(details.showsSign)
  const offered = SpokenLanguage.literals.filter(
    (each, at) => at < COMMON_LANGUAGES || stay.includes(each) || languages.includes(each),
  )
  const choose = (each: Spoken) => {
    if (languages.includes(each)) setLanguages(languages.filter((other) => other !== each))
    else if (languages.length < MAX_LANGUAGES) setLanguages([...languages, each])
  }
  const closeAll = () => {
    setStay(languages)
    setShowsAll(false)
  }

  return (
    <StepScreen
      title={texts.basics.title}
      progress={progress}
      onBack={onBack}
      onDone={onDone}
      onTakenBack={onTakenBack}
      change={{ languages, drinking, height, showsSign }}
      action={texts.basics.done}
    >
      <Text look="heading" style={{ marginTop: 18, marginBottom: 12 }}>
        {texts.basics.speak}
      </Text>
      <View style={choices}>
        <Languages offered={offered} picked={languages} onPress={choose} />
        <MoreChoices
          label={texts.basics.more}
          accessibilityLabel={`${texts.basics.speak}: ${texts.basics.more}`}
          onPress={() => setShowsAll(true)}
        />
      </View>
      {showsAll && (
        <BottomSheet close={texts.basics.languagesDone} onClose={closeAll}>
          <Text look="step" accessibilityRole="header">
            {texts.basics.speak}
          </Text>
          <View style={[choices, { marginTop: 8, marginBottom: 20 }]}>
            <Languages offered={SpokenLanguage.literals} picked={languages} onPress={choose} />
          </View>
          <MainButton label={texts.basics.languagesDone} onPress={closeAll} />
        </BottomSheet>
      )}

      <Text look="heading" style={{ marginTop: 28, marginBottom: 12 }}>
        {texts.basics.drinking}
      </Text>
      <View style={choices}>
        {Drinking.literals.map((each) => (
          <Choice
            key={each}
            label={texts.basics.drinkingOptions[each]}
            picked={each === drinking}
            // Nobody has to answer, so a second tap takes it back.
            onPress={() => setDrinking(each === drinking ? null : each)}
          />
        ))}
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginTop: 28 }}>
        <Sticker name="height" height={84} />
        <View style={{ flex: 1 }}>
          <View style={[line, { minHeight: 44 }]}>
            <Text look="step" color={height === null ? "soft" : "text"} style={{ flexShrink: 1 }}>
              {height === null ? texts.basics.height : texts.basics.centimeters(height)}
            </Text>
            {height !== null && (
              <LinkButton label={texts.basics.leaveOut} onPress={() => setHeight(null)} />
            )}
          </View>
          <Slider
            label={texts.basics.height}
            value={height}
            {...HEIGHT}
            words={height === null ? texts.basics.notSet : texts.basics.centimeters(height)}
            onChange={setHeight}
          />
        </View>
      </View>

      <View style={[line, { marginTop: 18 }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Sticker name={signSticker(sign)} height={60} />
          <Text look="heading">{texts.basics.signs[sign]}</Text>
        </View>
        <Choice
          label={showsSign ? texts.basics.signShown : texts.basics.showSign}
          picked={showsSign}
          onPress={() => setShowsSign(!showsSign)}
        />
      </View>
    </StepScreen>
  )
}

const Languages = ({
  offered,
  picked,
  onPress,
}: {
  offered: ReadonlyArray<Spoken>
  picked: ReadonlyArray<Spoken>
  onPress: (language: Spoken) => void
}) =>
  offered.map((each) => (
    <Choice
      key={each}
      label={spokenLanguageNames[each]}
      picked={picked.includes(each)}
      onPress={() => onPress(each)}
    />
  ))
