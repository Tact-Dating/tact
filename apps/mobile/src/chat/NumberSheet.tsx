import { useTexts } from "../texts/useTexts.ts"
import { BottomLink, MainButton } from "../ui/Button.tsx"
import { Paper } from "../ui/Paper.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Text } from "../ui/Text.tsx"

/** Asks before a phone number goes out. Every way out but "Yes" leaves the message as it was. */
export function NumberSheet({
  number,
  name,
  onSend,
  onClose,
}: {
  number: string
  /** Who would get it. Missing for someone from the feed. */
  name?: string
  onSend: () => void
  onClose: () => void
}) {
  const texts = useTexts().shareNumber
  return (
    <BottomSheet close={texts.notYet} onClose={onClose}>
      <Text look="step" accessibilityRole="header">
        {texts.title}
      </Text>
      <Paper
        surface="butter"
        seed={21}
        tilt={-1}
        style={{
          alignSelf: "flex-start",
          marginTop: 8,
          marginLeft: -4,
          paddingVertical: 11,
          paddingHorizontal: 20,
        }}
      >
        <Text look="strong" style={{ fontSize: 21, lineHeight: 27, fontVariant: ["tabular-nums"] }}>
          {number}
        </Text>
      </Paper>
      <Text color="soft" style={{ marginTop: 8, marginBottom: 14 }}>
        {name === undefined ? texts.personText : texts.text(name)}
      </Text>
      <MainButton label={texts.notYet} onPress={onClose} />
      <BottomLink label={texts.send} onPress={onSend} />
    </BottomSheet>
  )
}
