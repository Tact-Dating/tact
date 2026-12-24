import { useAtom } from "@effect/atom-react"
import { Language } from "@tact/api"
import { Pressable, View } from "react-native"
import { languageNames } from "../texts/languages.ts"
import { pickedLanguageAtom, useTexts } from "../texts/useTexts.ts"
import { Tick } from "../ui/icons.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, fonts } from "../ui/theme.ts"

export default function PickLanguage() {
  const texts = useTexts()
  const [picked, pick] = useAtom(pickedLanguageAtom)
  return (
    <SettingsScreen title={texts.language.title}>
      <View accessibilityRole="radiogroup">
        {[null, ...Language.literals].map((language) => {
          const on = language === picked
          return (
            <Pressable
              key={language}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              aria-checked={on}
              onPress={() => pick(language)}
              style={({ pressed }) => ({
                minHeight: 60,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                borderBottomWidth: 1,
                borderColor: colors.hairline,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <Text style={{ fontFamily: on ? fonts.strong : fonts.text }}>
                {language === null ? texts.language.asPhone : languageNames[language]}
              </Text>
              {on && <Tick />}
            </Pressable>
          )
        })}
      </View>
    </SettingsScreen>
  )
}
