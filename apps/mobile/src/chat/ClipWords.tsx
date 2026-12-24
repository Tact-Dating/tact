import { useState } from "react"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** A longer text is folded, in letters. */
const FOLDED = 140

const fold = (words: string) => {
  const start = words.slice(0, FOLDED)
  return `${start.slice(0, Math.max(start.lastIndexOf(" "), FOLDED / 2)).trimEnd()}…`
}

/** What was said in a voice message or a round video. */
export function ClipWords({ words, color = colors.text }: { words: string; color?: string }) {
  const texts = useTexts()
  const [open, setOpen] = useState(false)
  const isLong = words.length > FOLDED * 1.2
  return (
    <>
      <Text color={color}>{isLong && !open ? fold(words) : words}</Text>
      {isLong && (
        <LinkButton
          label={open ? texts.clips.less : texts.clips.all}
          onPress={() => setOpen(!open)}
          style={{ alignSelf: "flex-start", marginLeft: -8, marginTop: -6, marginBottom: -10 }}
        />
      )}
    </>
  )
}
