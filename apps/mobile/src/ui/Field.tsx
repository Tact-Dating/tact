import { TextInput, type TextInputProps } from "react-native"
import { colors, fonts } from "./theme.ts"

/** Where someone types one thing that a whole screen asks for. */
export function Field({ style, ...props }: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={colors.fieldLine}
      selectionColor={colors.gold}
      keyboardAppearance="dark"
      {...props}
      style={[
        {
          width: "100%",
          height: 62,
          paddingHorizontal: 20,
          borderWidth: 1,
          borderColor: colors.fieldLine,
          borderRadius: 20,
          backgroundColor: colors.field,
          color: colors.text,
          fontFamily: fonts.medium,
          fontSize: 20,
        },
        style,
      ]}
    />
  )
}
