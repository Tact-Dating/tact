import { useState } from "react"
import { View } from "react-native"
import { allLicenses } from "../licenses/allLicenses.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Row } from "../ui/Row.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Text } from "../ui/Text.tsx"

/** Whose work is in the app, and under which license. `licenses/collect.mjs` writes the list. */
export default function Licenses() {
  const texts = useTexts()
  const [open, setOpen] = useState<string | null>(null)
  return (
    <SettingsScreen title={texts.legal.licenses}>
      <Text color="soft" style={{ marginBottom: 12 }}>
        {texts.legal.licensesText}
      </Text>
      {allLicenses.map(({ name, text }) => (
        <View key={name}>
          <Row title={name} onPress={() => setOpen(open === name ? null : name)} />
          {open === name && <License text={text} />}
        </View>
      ))}
    </SettingsScreen>
  )
}

/** In pieces, because a phone can't draw one text that is as long as the longest of these. */
const License = ({ text }: { text: string }) => (
  <View style={{ gap: 10, paddingVertical: 14 }}>
    {text.split(/\n\s*\n/).map((piece, at) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: the pieces never change their places
      <Text key={at} look="small" color="soft">
        {piece.replace(/\s*\n\s*/g, " ").trim()}
      </Text>
    ))}
  </View>
)
