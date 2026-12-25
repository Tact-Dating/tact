import { MAX_MESSAGE_LENGTH } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { NumberSheet } from "../chat/NumberSheet.tsx"
import { phoneNumbersIn } from "../chat/phoneNumber.ts"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { PlainField } from "../ui/Field.tsx"
import { HoldsStill } from "../ui/HoldsStill.tsx"
import { BlueDiamond, Diamond } from "../ui/icons.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors, titleFont } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"

/**
 * Writes to someone without a match. It doesn't say how many diamonds are left.
 * Without any, they can still write first and buy then.
 */
export function NoteSheet({
  text,
  isOut,
  onText,
  onSend,
  onBuy,
  onClose,
}: {
  text: string
  /** There is no diamond left. */
  isOut: boolean
  onText: (text: string) => void
  /** Answers with what went wrong, or null. */
  onSend: () => Promise<string | null>
  onBuy: () => void
  onClose: () => void
}) {
  const texts = useTexts()
  const { waiting, problem, ask, forget } = useAsk()
  const { blocked, note } = useNeedsInternet(texts.offline.needsForNote)
  const disabled = blocked || waiting || (!isOut && text.trim() === "")
  const [number, setNumber] = useState<string | null>(null)
  const send = () => {
    setNumber(null)
    void ask(onSend)
  }
  const press = () => {
    if (isOut) return onBuy()
    const found = phoneNumbersIn(text)[0]
    if (found === undefined) send()
    else setNumber(found.shown)
  }
  if (number !== null) {
    return <NumberSheet number={number} onSend={send} onClose={() => setNumber(null)} />
  }
  return (
    <BottomSheet close={texts.diamonds.notNow} onClose={onClose} stays={waiting}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <BlueDiamond size={56} />
        <Text look="step" accessibilityRole="header" style={{ flex: 1 }}>
          {texts.diamonds.noteTitle}
        </Text>
      </View>
      <Text color="soft" style={{ marginVertical: 8 }}>
        {texts.diamonds.noteText}
      </Text>
      <Text look="label" style={{ fontSize: 15 }}>
        {texts.diamonds.note}
      </Text>
      <HoldsStill>
        <PlainField
          accessibilityLabel={texts.diamonds.note}
          multiline
          maxLength={MAX_MESSAGE_LENGTH}
          editable={!waiting}
          value={text}
          onChangeText={(next) => {
            onText(next)
            forget()
          }}
          style={{
            height: 122,
            fontFamily: titleFont(text),
            fontSize: 23,
            lineHeight: 28,
          }}
        />
      </HoldsStill>
      {note ?? <Problem text={problem} />}
      <MainButton
        icon={<Diamond size={20} color={disabled ? colors.ink : colors.white} />}
        label={isOut ? texts.diamonds.buyMore : texts.diamonds.send}
        disabled={disabled}
        waiting={waiting && texts.loading.sending}
        onPress={press}
        style={{ marginTop: 10 }}
      />
    </BottomSheet>
  )
}
