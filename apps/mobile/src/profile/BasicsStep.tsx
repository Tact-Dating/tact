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
import { Choice, LinkButton } from "../ui/Button.tsx"
import { Drawing } from "../ui/Drawing.tsx"
import { Slider } from "../ui/Slider.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { signDrawings } from "./drawings.ts"
import { StepScreen } from "./StepScreen.tsx"
import { spokenLanguageNames } from "./spokenLanguages.ts"
import type { StepProps } from "./steps.ts"

const line = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
} as const
const choices = { flexDirection: "row", flexWrap: "wrap", gap: 8 } as const

export function BasicsStep({ profile, progress, onBack, onDone }: StepProps) {
  const { details, sign } = profile
  const texts = useTexts()
  const language = useLanguage()
  const [languages, setLanguages] = useState<ReadonlyArray<Spoken>>(
    // Most people speak the one that they use the app in.
    progress && details.languages.length === 0 ? [language] : details.languages,
  )
  const [showsAll, setShowsAll] = useState(false)
  const [drinking, setDrinking] = useState(details.drinking)
  const [height, setHeight] = useState(details.height)
  const [showsSign, setShowsSign] = useState(details.showsSign)
  const { waiting, problem, ask } = useAsk()
  const offered = SpokenLanguage.literals.filter(
    (each, at) => showsAll || at < COMMON_LANGUAGES || details.languages.includes(each),
  )

  return (
    <StepScreen
      title={texts.basics.title}
      progress={progress}
      onBack={onBack}
      disabled={false}
      waiting={waiting}
      action={progress && texts.basics.done}
      problem={problem}
      onAction={() => ask(() => onDone({ languages, drinking, height, showsSign }))}
    >
      <View style={[line, { marginTop: 18, marginBottom: 4 }]}>
        <Text look="label">{texts.basics.speak}</Text>
        {!showsAll && (
          <LinkButton
            label={texts.basics.more}
            onPress={() => setShowsAll(true)}
            style={{ marginRight: -8 }}
          />
        )}
      </View>
      <View style={choices}>
        {offered.map((each) => {
          const picked = languages.includes(each)
          return (
            <Choice
              key={each}
              label={spokenLanguageNames[each]}
              picked={picked}
              onPress={() => {
                if (picked) setLanguages(languages.filter((other) => other !== each))
                else if (languages.length < MAX_LANGUAGES) setLanguages([...languages, each])
              }}
            />
          )
        })}
      </View>

      <Text look="label" style={{ marginTop: 28, marginBottom: 12 }}>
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

      <View style={[line, { marginTop: 20 }]}>
        <Text look="label">{texts.basics.height}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 }}>
          {height !== null && (
            <LinkButton label={texts.basics.leaveOut} onPress={() => setHeight(null)} />
          )}
          <Text look="label" color={height === null ? colors.quiet : colors.text}>
            {height === null ? texts.basics.notSet : texts.basics.centimeters(height)}
          </Text>
        </View>
      </View>
      <Slider
        label={texts.basics.height}
        value={height}
        {...HEIGHT}
        words={height === null ? texts.basics.notSet : texts.basics.centimeters(height)}
        onChange={setHeight}
      />

      <View style={[line, { marginTop: 18 }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Drawing lines={signDrawings[sign]} size={32} />
          <Text look="label">{texts.basics.signs[sign]}</Text>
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
