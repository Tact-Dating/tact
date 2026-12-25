import { useTexts } from "../texts/useTexts.ts"
import { BottomLink, MainButton } from "../ui/Button.tsx"
import { Paper } from "../ui/Paper.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Text } from "../ui/Text.tsx"
import type { Contact } from "./contact.ts"

/** Asks before a phone number or a name in another app goes out. Every way out but "Yes" leaves the message as it was. */
export function ContactSheet({
  contact,
  name,
  onSend,
  onClose,
}: {
  contact: Contact
  /** Who would get it. Missing for someone from the feed. */
  name?: string
  onSend: () => void
  onClose: () => void
}) {
  const { shareNumber, shareHandle } = useTexts()
  const texts = contact.kind === "number" ? shareNumber : shareHandle
  return (
    <BottomSheet close={shareNumber.notYet} onClose={onClose}>
      <Text look="step" accessibilityRole="header">
        {contact.kind === "number" ? shareNumber.title : shareHandle.title(contact.app)}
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
          {contact.shown}
        </Text>
      </Paper>
      <Text color="soft" style={{ marginTop: 8, marginBottom: 14 }}>
        {name === undefined ? texts.personText : texts.text(name)}
      </Text>
      <MainButton label={shareNumber.notYet} onPress={onClose} />
      <BottomLink label={shareNumber.send} onPress={onSend} />
    </BottomSheet>
  )
}
