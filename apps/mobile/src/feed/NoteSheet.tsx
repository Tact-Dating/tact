import { MAX_MESSAGE_LENGTH } from "@tact/api"
import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Field } from "../ui/Field.tsx"
import { Diamond } from "../ui/icons.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors, fonts } from "../ui/theme.ts"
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
  const disabled = waiting || (!isOut && text.trim() === "")
  return (
    <BottomSheet close={texts.diamonds.notNow} onClose={onClose}>
      <Text look="title" accessibilityRole="header">
        {texts.diamonds.noteTitle}
      </Text>
      <Text color={colors.quiet} style={{ marginBottom: 12 }}>
        {texts.diamonds.noteText}
      </Text>
      <Field
        accessibilityLabel={texts.diamonds.note}
        placeholder={texts.diamonds.note}
        multiline
        maxLength={MAX_MESSAGE_LENGTH}
        editable={!waiting}
        value={text}
        onChangeText={(next) => {
          onText(next)
          forget()
        }}
        textAlignVertical="top"
        style={{
          height: 118,
          paddingVertical: 16,
          paddingHorizontal: 18,
          fontFamily: fonts.text,
          fontSize: 17,
          lineHeight: 25,
        }}
      />
      <Problem text={problem} />
      <View style={{ marginTop: 10 }}>
        <MainButton
          icon={<Diamond size={20} color={disabled ? colors.onOff : colors.onWhite} />}
          label={isOut ? texts.diamonds.buyMore : texts.diamonds.send}
          disabled={disabled}
          waiting={waiting && texts.loading.sending}
          onPress={() => (isOut ? onBuy() : void ask(onSend))}
        />
        <LinkButton
          label={texts.diamonds.notNow}
          onPress={onClose}
          style={{ alignSelf: "center", marginTop: 4 }}
        />
      </View>
    </BottomSheet>
  )
}
