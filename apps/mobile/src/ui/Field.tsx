import type { ReactNode } from "react"
import { TextInput, type TextInputProps, View } from "react-native"
import { Paper } from "./Paper.tsx"
import { useSurface } from "./surface.tsx"
import { Text } from "./Text.tsx"
import { colors, fonts, titleFont } from "./theme.ts"

/** Where someone types one thing that a whole screen asks for: a yellow note. */
export function Field({
  label,
  before,
  after,
  style,
  value,
  ...props
}: TextInputProps & {
  /** Stands on the note. Without it, screen readers need an `accessibilityLabel`. */
  label?: string
  /** What stands before the words, on the same line. */
  before?: ReactNode
  /** Stands next to the words, like a button that fills them in. */
  after?: ReactNode
}) {
  return (
    <Paper surface="butter" seed={7} style={{ paddingHorizontal: 22, paddingVertical: 14 }}>
      {label !== undefined && (
        <Text look="label" style={{ fontSize: 15 }}>
          {label}
        </Text>
      )}
      {before}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <TextInput
          placeholderTextColor="rgba(23,48,47,0.5)"
          selectionColor={colors.pine}
          keyboardAppearance="light"
          {...(label !== undefined && { accessibilityLabel: label })}
          {...props}
          value={value}
          style={[
            {
              // Otherwise the browser puts it under the paper.
              position: "relative",
              flex: 1,
              minWidth: 0,
              height: 46,
              padding: 0,
              color: colors.ink,
              fontFamily: titleFont(value ?? ""),
              fontSize: 32,
              // The browser's own line around it would lie over the paper.
              outlineStyle: "solid",
              outlineWidth: 0,
            },
            style,
          ]}
        />
        {after}
      </View>
    </Paper>
  )
}

/** A field among other things, like in a sheet. */
export function PlainField({ style, multiline = false, ...props }: TextInputProps) {
  const { field, onField, soft, dark } = useSurface()
  return (
    <TextInput
      placeholderTextColor={dark ? "#4C6361" : soft}
      selectionColor={colors.pine}
      keyboardAppearance="light"
      multiline={multiline}
      {...(multiline && { textAlignVertical: "top" })}
      {...props}
      style={[
        {
          position: "relative",
          minHeight: 48,
          paddingHorizontal: 17,
          paddingVertical: multiline ? 14 : 10,
          borderWidth: 1,
          borderColor: "#7D918F",
          borderRadius: multiline ? 18 : 24,
          backgroundColor: field,
          color: onField,
          fontFamily: fonts.text,
          fontSize: 16,
        },
        style,
      ]}
    />
  )
}
