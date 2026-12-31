import { useState } from "react"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"

/** A longer text is folded, in letters. */
const FOLDED = 140

const fold = (words: string) => {
  const start = words.slice(0, FOLDED)
  return `${start.slice(0, Math.max(start.lastIndexOf(" "), FOLDED / 2)).trimEnd()}…`
}

/** What was said in a voice message. `room` stays free at the end of it. */
export function ClipWords({ words, room = "" }: { words: string; room?: string }) {
  const texts = useTexts()
  const [open, setOpen] = useState(false)
  const isLong = words.length > FOLDED * 1.2
  return (
    <>
      <Text>
        {isLong && !open ? fold(words) : words}
        {!isLong && room}
      </Text>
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
