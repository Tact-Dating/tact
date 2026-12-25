import { MATCHING_CONSENT, type Matching, Sex } from "@tact/api"
import { useState } from "react"
import { Pressable, View } from "react-native"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { Choice, MainButton } from "../ui/Button.tsx"
import { Tick } from "../ui/icons.tsx"
import { Missing, useMissing } from "../ui/Missing.tsx"
import { Paper } from "../ui/Paper.tsx"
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
  const { blocked, note: needs } = useNeedsInternet()
  const { isReady, gapOf } = useMissing({
    sex: sex === null ? texts.missing.one : null,
    wantsToMeet: wantsToMeet.length === 0 ? texts.missing.some : null,
    agreed: agreed ? null : texts.missing.consent,
  })

  return (
    <Screen onBack={onBack}>
      <View style={{ gap: 26 }}>
        <Text look="title" accessibilityRole="header">
          {texts.who.title}
        </Text>
        <Text look="lead" color="soft" style={{ marginTop: -14 }}>
          {texts.who.text}
        </Text>
        <Missing gap={gapOf("sex")}>
          <Choices
            title={texts.who.me}
            options={texts.who.meOptions}
            chosen={sex === null ? [] : [sex]}
            onPick={setSex}
            one
          />
        </Missing>
        <Missing gap={gapOf("wantsToMeet")}>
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
        </Missing>
      </View>
      <View style={{ gap: 14 }}>
        <Missing gap={gapOf("agreed")}>
          <Paper surface="paper" seed={4} style={{ padding: 18 }}>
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
                  borderWidth: 1.5,
                  borderColor: colors.pine,
                  borderRadius: 4,
                  backgroundColor: agreed ? colors.pine : colors.white,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {agreed && <Tick color={colors.white} />}
              </View>
              {/* The words are the ones in the privacy policy. */}
              <Text look="small" style={{ flex: 1 }}>
                {MATCHING_CONSENT.text[language]}
              </Text>
            </Pressable>
          </Paper>
        </Missing>
        <Text look="small" color="soft" style={{ marginBottom: 2 }}>
          {texts.who.shown}
        </Text>
        {needs ?? <Problem text={problem} />}
        <MainButton
          label={texts.common.continue}
          disabled={blocked}
          waiting={waiting && texts.loading.saving}
          onPress={() =>
            isReady() &&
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
      <Text look="heading">{title}</Text>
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
