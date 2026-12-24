import { Look, lineProblem, MAX_LINE_LENGTH } from "@tact/api"
import { useState } from "react"
import { Pressable, TextInput, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Text } from "../ui/Text.tsx"
import { colors, fonts, lookColors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { StepScreen } from "./StepScreen.tsx"
import type { StepProps } from "./steps.ts"

export function LineStep({ profile: { details }, progress, onBack, onDone }: StepProps) {
  const texts = useTexts()
  const [look, setLook] = useState(details.look)
  const [typed, setTyped] = useState(details.line)
  const { waiting, problem, ask, forget } = useAsk()
  const line = typed.trim().replace(/\n{2,}/g, "\n")
  const wrong = lineProblem(line)

  return (
    <StepScreen
      title={texts.line.title}
      progress={progress}
      onBack={onBack}
      disabled={wrong !== null}
      waiting={waiting}
      problem={wrong === null ? problem : texts.line[wrong]}
      onAction={() => ask(() => onDone({ look, line }))}
    >
      <Text look="label" style={{ marginTop: 26, marginBottom: 12 }}>
        {texts.line.look}
      </Text>
      <View
        accessibilityRole="radiogroup"
        style={{ flexDirection: "row", justifyContent: "space-between" }}
      >
        {Look.literals.map((each) => (
          <Pressable
            key={each}
            accessibilityRole="radio"
            accessibilityLabel={texts.line.looks[each]}
            accessibilityState={{ checked: each === look }}
            aria-checked={each === look}
            onPress={() => setLook(each)}
            style={{
              width: 50,
              height: 50,
              padding: 4,
              borderWidth: 2,
              borderColor: each === look ? colors.text : "transparent",
              borderRadius: 25,
            }}
          >
            <View style={{ flex: 1, borderRadius: 19, backgroundColor: lookColors[each] }} />
          </Pressable>
        ))}
      </View>
      <Text look="label" style={{ marginTop: 30, marginBottom: 12 }}>
        {texts.line.about}
      </Text>
      <View style={{ borderRadius: 24, backgroundColor: lookColors[look] }}>
        <TextInput
          accessibilityLabel={texts.line.about}
          multiline
          value={typed}
          onChangeText={(next) => {
            setTyped(next)
            forget()
          }}
          maxLength={MAX_LINE_LENGTH}
          placeholder={texts.line.placeholder}
          placeholderTextColor="rgba(255,248,238,0.55)"
          selectionColor={colors.gold}
          keyboardAppearance="dark"
          textAlignVertical="top"
          style={{
            height: 208,
            paddingTop: 24,
            paddingHorizontal: 24,
            color: colors.text,
            fontFamily: fonts.title,
            fontSize: 28,
            lineHeight: 35,
            letterSpacing: -0.7,
          }}
        />
        <Text
          look="small"
          color={colors.soft}
          style={{ alignSelf: "flex-end", paddingHorizontal: 20, paddingBottom: 14 }}
        >
          {typed.length} / {MAX_LINE_LENGTH}
        </Text>
      </View>
    </StepScreen>
  )
}
