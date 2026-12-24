import type { ReactNode } from "react"
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native"
import { Text } from "./Text.tsx"
import { colors, fonts, type Look, looks, night } from "./theme.ts"

interface ButtonProps extends Omit<PressableProps, "style" | "children"> {
  readonly label: string
  readonly style?: StyleProp<ViewStyle>
  /** The kind of screen it stands on. */
  readonly on?: Look
}

const pressedOpacity = (pressed: boolean) => (pressed ? 0.7 : 1)

/** The one main action on a screen. */
export function MainButton({ label, style, on = "light", ...props }: ButtonProps) {
  const dark = on === "dark"
  const background = props.disabled ? colors.off : dark ? colors.sun : colors.ink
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
          backgroundColor: background,
          opacity: pressedOpacity(pressed),
        },
        style,
      ]}
    >
      <Text look="strong" color={dark || props.disabled ? colors.ink : colors.white}>
        {label}
      </Text>
    </Pressable>
  )
}

/** An action that belongs to one line of a list. */
export function SmallButton({ label, ...props }: Omit<ButtonProps, "style" | "on">) {
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      style={({ pressed }) => ({
        minHeight: 44,
        borderRadius: 22,
        paddingHorizontal: 18,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.ink,
        opacity: pressedOpacity(pressed),
      })}
    >
      <Text color={colors.white} style={{ fontFamily: fonts.strong, fontSize: 15 }}>
        {label}
      </Text>
    </Pressable>
  )
}

/** Several equal ways forward, each with its own picture. */
export function WayButton({ label, icon, ...props }: ButtonProps & { icon: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      style={({ pressed }) => ({
        minHeight: 56,
        borderRadius: 28,
        flexDirection: "row",
        gap: 12,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: night.text,
        opacity: pressedOpacity(pressed),
      })}
    >
      {icon}
      <Text look="strong">{label}</Text>
    </Pressable>
  )
}

/** A quiet action, underlined like in the prototype. Red when it can't be undone. */
export function LinkButton({
  label,
  style,
  on = "light",
  danger = false,
  ...props
}: ButtonProps & { danger?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      style={({ pressed }) => [
        {
          minHeight: 44,
          paddingHorizontal: 8,
          justifyContent: "center",
          opacity: props.disabled ? 0.55 : pressedOpacity(pressed),
        },
        style,
      ]}
    >
      <Text
        color={danger ? colors.danger : looks[on].text}
        style={{ fontFamily: fonts.strong, fontSize: 15, textDecorationLine: "underline" }}
      >
        {label}
      </Text>
    </Pressable>
  )
}

/** Something that only exists in development. Dashed, so nobody takes it for the app. */
export function TestButton({ label, on = "light", style, ...props }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      style={[
        {
          minHeight: 44,
          paddingHorizontal: 14,
          borderWidth: 1.5,
          borderStyle: "dashed",
          borderColor: looks[on].soft,
          borderRadius: 22,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      <Text look="small" color={looks[on].soft} style={{ fontFamily: fonts.strong }}>
        {label}
      </Text>
    </Pressable>
  )
}
