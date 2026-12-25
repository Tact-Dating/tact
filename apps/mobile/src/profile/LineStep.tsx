import { useAtomValue } from "@effect/atom-react"
import { Look, lineProblem, MAX_LINE_LENGTH } from "@tact/api"
import { useState } from "react"
import { Pressable, TextInput, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Choice } from "../ui/Button.tsx"
import { Paper } from "../ui/Paper.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, lookSurfaces, surfaces, titleFont } from "../ui/theme.ts"
import { wordListsAtom } from "../wordLists.ts"
import { StepScreen } from "./StepScreen.tsx"
import { rememberStarter, STARTERS, starterBefore } from "./starters.ts"
import type { StepProps } from "./steps.ts"

export function LineStep({
  profile: { details },
  progress,
  onBack,
  onDone,
  onTakenBack,
}: StepProps) {
  const texts = useTexts()
  const [look, setLook] = useState(details.look)
  const [typed, setTyped] = useState(details.line)
  const [starter, setStarter] = useState(starterBefore)
  const { start, example } = texts.line.starters[starter]
  const [typing, setTyping] = useState(false)
  const line = typed.trim().replace(/\n{2,}/g, "\n")
  const lists = useAtomValue(wordListsAtom)
  const wrong = lineProblem(line, lists)

  return (
    <StepScreen
      title={texts.line.title}
      text={texts.line.text}
      progress={progress}
      onBack={onBack}
      onDone={onDone}
      onTakenBack={onTakenBack}
      change={{ look, line }}
      typing={typing}
      wrong={wrong && texts.line[wrong]}
    >
      <Text look="label" style={{ marginTop: 22, marginBottom: 8 }}>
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
              borderColor: each === look ? colors.butter : "transparent",
              borderRadius: 25,
            }}
          >
            <View
              style={{
                flex: 1,
                borderWidth: 1,
                borderColor: "rgba(255,255,255,0.45)",
                borderRadius: 19,
                backgroundColor: surfaces[lookSurfaces[each]].ground,
              }}
            />
          </Pressable>
        ))}
      </View>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={texts.line.starts}
        style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 20 }}
      >
        {STARTERS.map((each) => (
          <Choice
            key={each}
            one
            label={texts.line.starters[each].name}
            picked={each === starter}
            onPress={() => {
              setStarter(each)
              rememberStarter(each)
            }}
          />
        ))}
      </View>
      <Paper
        surface={lookSurfaces[look]}
        seed={9}
        tilt={-1}
        style={{ marginTop: 22, paddingTop: 22, paddingHorizontal: 24, paddingBottom: 14 }}
      >
        <Text look="label" style={{ fontSize: 15 }}>
          {start}
        </Text>
        <TextInput
          accessibilityLabel={start}
          multiline
          value={typed}
          onChangeText={setTyped}
          onFocus={() => setTyping(true)}
          onBlur={() => setTyping(false)}
          maxLength={MAX_LINE_LENGTH}
          placeholder={example}
          placeholderTextColor="rgba(255,255,255,0.65)"
          selectionColor={colors.butter}
          keyboardAppearance="light"
          textAlignVertical="top"
          style={{
            // Otherwise the browser puts it under the paper.
            position: "relative",
            height: 196,
            marginTop: 4,
            padding: 0,
            color: colors.white,
            fontFamily: titleFont(typed || example),
            fontSize: 32,
            lineHeight: 38,
            letterSpacing: -0.3,
            outlineStyle: "solid",
            outlineWidth: 0,
          }}
        />
        <Text look="small" color="soft" style={{ alignSelf: "flex-end" }}>
          {typed.length} / {MAX_LINE_LENGTH}
        </Text>
      </Paper>
    </StepScreen>
  )
}
