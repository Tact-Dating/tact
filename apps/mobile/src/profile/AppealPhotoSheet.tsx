import { MAX_APPEAL_NOTE } from "@tact/api"
import { useState } from "react"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { PlainField } from "../ui/Field.tsx"
import { HoldsStill } from "../ui/HoldsStill.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Text } from "../ui/Text.tsx"

/** The one time that someone can say why a refused photo or video is fine. */
export function AppealPhotoSheet({
  onSend,
  onClose,
}: {
  onSend: (note: string) => void
  onClose: () => void
}) {
  const texts = useTexts()
  const { title, text, note: label } = texts.photos.appeal
  const [note, setNote] = useState("")
  return (
    <BottomSheet close={texts.appeal.notNow} onClose={onClose}>
      <Text look="step" accessibilityRole="header">
        {title}
      </Text>
      <Text color="soft" style={{ marginTop: 8, marginBottom: 14 }}>
        {text}
      </Text>
      <HoldsStill>
        <PlainField
          accessibilityLabel={label}
          placeholder={label}
          multiline
          maxLength={MAX_APPEAL_NOTE}
          value={note}
          onChangeText={setNote}
          style={{ height: 122 }}
        />
      </HoldsStill>
      <MainButton
        label={texts.appeal.send}
        disabled={note.trim() === ""}
        onPress={() => onSend(note.trim())}
        style={{ marginTop: 14 }}
      />
    </BottomSheet>
  )
}
