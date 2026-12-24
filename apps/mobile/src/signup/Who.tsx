import { MATCHING_CONSENT, type Matching, Sex } from "@tact/api"
import { useState } from "react"
import { Pressable, View } from "react-native"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { Choice, MainButton } from "../ui/Button.tsx"
import { Tick } from "../ui/icons.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"

export function Who({
  onBack,
  onDone,
}: {
  onBack: () => void
  onDone: (matching: Matching) => Promise<string | null>
}) {
  const texts = useTexts()
  const language = useLanguage()
  const [sex, setSex] = useState<Sex | null>(null)
  const [wantsToMeet, setWantsToMeet] = useState<ReadonlyArray<Sex>>([])
  const [agreed, setAgreed] = useState(false)
  const { waiting, problem, ask } = useAsk()
  const ready = sex !== null && wantsToMeet.length > 0 && agreed

  return (
    <Screen onBack={onBack}>
      <View style={{ gap: 26 }}>
        <Text look="title" accessibilityRole="header">
          {texts.who.title}
        </Text>
        <Choices
          title={texts.who.me}
          options={texts.who.meOptions}
          chosen={sex === null ? [] : [sex]}
          onPick={setSex}
          one
        />
        <Choices
          title={texts.who.them}
          options={texts.who.themOptions}
          chosen={wantsToMeet}
          onPick={(picked) =>
            setWantsToMeet((all) =>
              all.includes(picked) ? all.filter((each) => each !== picked) : [...all, picked],
            )
          }
        />
      </View>
      <View style={{ gap: 14 }}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: agreed }}
          aria-checked={agreed}
          onPress={() => setAgreed((before) => !before)}
          style={{ flexDirection: "row", gap: 14 }}
        >
          <View
            style={{
              width: 26,
              height: 26,
              borderWidth: 1,
              borderColor: agreed ? colors.burgundyLine : colors.fieldLine,
              borderRadius: 8,
              backgroundColor: agreed ? colors.burgundy : colors.field,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {agreed && <Tick />}
          </View>
          {/* The words are the ones in the privacy policy. */}
          <Text look="small" color={colors.soft} style={{ flex: 1 }}>
            {MATCHING_CONSENT.text[language]}
          </Text>
        </Pressable>
        <Text look="small" color={colors.quiet} style={{ marginLeft: 40, marginBottom: 6 }}>
          {texts.who.shown}
        </Text>
        <Problem text={problem} />
        <MainButton
          label={texts.common.continue}
          disabled={!ready}
          waiting={waiting && texts.loading.saving}
          onPress={() =>
            sex !== null &&
            ask(() =>
              onDone({
                sex,
                wantsToMeet,
                consent: { version: MATCHING_CONSENT.version, language },
              }),
            )
          }
        />
      </View>
    </Screen>
  )
}

export function Choices({
  title,
  options,
  chosen,
  onPick,
  one = false,
}: {
  title: string
  options: Record<Sex, string>
  chosen: ReadonlyArray<Sex>
  onPick: (picked: Sex) => void
  /** Only one can be chosen. */
  one?: boolean
}) {
  return (
    <View style={{ gap: 12 }} accessibilityRole={one ? "radiogroup" : undefined}>
      <Text look="label">{title}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {Sex.literals.map((value) => (
          <Choice
            key={value}
            label={options[value]}
            picked={chosen.includes(value)}
            one={one}
            onPress={() => onPick(value)}
          />
        ))}
      </View>
    </View>
  )
}
