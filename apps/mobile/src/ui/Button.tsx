import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native"
import { Text } from "./Text.tsx"
import { colors, fonts } from "./theme.ts"

interface ButtonProps extends Omit<PressableProps, "style" | "children"> {
  readonly label: string
  readonly style?: StyleProp<ViewStyle>
}

const faded = (pressed: boolean, disabled: boolean | null | undefined) =>
  disabled ? 0.45 : pressed ? 0.7 : 1

/** The one main action on a screen. */
export function MainButton({ label, style, ...props }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      style={({ pressed }) => [
        {
          minHeight: 56,
          borderRadius: 28,
          paddingHorizontal: 24,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.ink,
          opacity: faded(pressed, props.disabled),
        },
        style,
      ]}
    >
      <Text look="strong" color={colors.white}>
        {label}
      </Text>
    </Pressable>
  )
}

/** A quiet action, underlined like in the prototype. */
export function LinkButton({ label, style, ...props }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      style={({ pressed }) => [
        {
          minHeight: 44,
          paddingHorizontal: 8,
          justifyContent: "center",
          opacity: faded(pressed, props.disabled),
        },
        style,
      ]}
    >
      <Text
        look="small"
        style={{ fontFamily: fonts.strong, fontSize: 15, textDecorationLine: "underline" }}
      >
        {label}
      </Text>
    </Pressable>
  )
}
