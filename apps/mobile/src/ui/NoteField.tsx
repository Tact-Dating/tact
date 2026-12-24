import { TextInput } from "react-native"
import { colors, fonts } from "./theme.ts"

/** A few lines in someone's own words, under a list of choices. */
export const NoteField = ({
  label,
  value,
  onChange,
  maxLength,
}: {
  label: string
  value: string
  onChange: (text: string) => void
  maxLength: number
}) => (
  <TextInput
    accessibilityLabel={label}
    placeholder={label}
    placeholderTextColor={colors.quiet}
    selectionColor={colors.gold}
    keyboardAppearance="dark"
    multiline
    value={value}
    onChangeText={onChange}
    maxLength={maxLength}
    textAlignVertical="top"
    style={{
      minHeight: 96,
      marginTop: 18,
      padding: 16,
      borderRadius: 18,
      backgroundColor: colors.bubble,
      fontFamily: fonts.text,
      fontSize: 16,
      color: colors.text,
    }}
  />
)
