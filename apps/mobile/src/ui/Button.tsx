import type { ReactNode } from "react"
import {
  ActivityIndicator,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native"
import { Text } from "./Text.tsx"
import { colors } from "./theme.ts"

interface ButtonProps extends Omit<PressableProps, "style" | "children"> {
  readonly label: string
  readonly style?: StyleProp<ViewStyle>
}

const pressedOpacity = (pressed: boolean) => (pressed ? 0.7 : 1)

/** The large buttons at the bottom of a screen. Use `MainButton` or `SecondButton`. */
function LargeButton({
  label,
  icon,
  style,
  main,
  danger = false,
  ...props
}: ButtonProps & { icon?: ReactNode; main: boolean; danger?: boolean }) {
  const [background, border, text] = props.disabled
    ? [colors.off, colors.off, colors.onOff]
    : main
      ? [colors.white, colors.white, colors.onWhite]
      : [
          colors.outlined,
          danger ? colors.rose : colors.fieldLine,
          danger ? colors.rose : colors.text,
        ]
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      style={({ pressed }) => [
        {
          minHeight: 54,
          borderWidth: 1,
          borderColor: border,
          borderRadius: 27,
          paddingHorizontal: 20,
          paddingVertical: 8,
          flexDirection: "row",
          gap: 10,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: background,
          opacity: pressedOpacity(pressed),
        },
        style,
      ]}
    >
      {icon}
      <Text look="strong" color={text} style={{ flexShrink: 1, textAlign: "center" }}>
        {label}
      </Text>
    </Pressable>
  )
}

/** The one main action on a screen. */
export const MainButton = (props: ButtonProps & { icon?: ReactNode }) => (
  <LargeButton {...props} main />
)

/** Another way forward, next to the main one or instead of it. */
export const SecondButton = (props: ButtonProps & { icon?: ReactNode; danger?: boolean }) => (
  <LargeButton {...props} main={false} />
)

/** An action that belongs to one line of a list. */
export function SmallButton({
  label,
  waiting = false,
  ...props
}: Omit<ButtonProps, "style"> & { waiting?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: waiting, disabled: waiting }}
      disabled={waiting}
      {...props}
      style={({ pressed }) => ({
        minHeight: 44,
        borderRadius: 22,
        paddingHorizontal: 18,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.white,
        opacity: pressedOpacity(pressed),
      })}
    >
      {/* The words stay underneath, so that it keeps its width. */}
      <Text look="strong" color={colors.onWhite} style={{ fontSize: 15, opacity: waiting ? 0 : 1 }}>
        {label}
      </Text>
      {waiting && <ActivityIndicator color={colors.onWhite} style={{ position: "absolute" }} />}
    </Pressable>
  )
}

/** Leaves or skips. Underlined where it stands in a line of a list. */
export function LinkButton({
  label,
  style,
  danger = false,
  underlined = false,
  color = danger ? colors.rose : colors.text,
  ...props
}: ButtonProps & { danger?: boolean; underlined?: boolean; color?: string }) {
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
        look="label"
        color={color}
        style={{ fontSize: 15, textDecorationLine: underlined ? "underline" : "none" }}
      >
        {label}
      </Text>
    </Pressable>
  )
}

/** Something to pick, alone or with others. Burgundy once it is picked. */
export function Choice({
  label,
  picked,
  one = false,
  onPress,
}: {
  label: string
  picked: boolean
  /** Only one of the group can be picked. */
  one?: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole={one ? "radio" : "checkbox"}
      accessibilityState={{ checked: picked }}
      aria-checked={picked}
      onPress={onPress}
      style={{
        minHeight: 44,
        paddingHorizontal: 17,
        paddingVertical: 6,
        borderWidth: 1,
        borderColor: picked ? colors.burgundyLine : colors.choiceLine,
        borderRadius: 22,
        backgroundColor: picked ? colors.burgundy : colors.field,
        justifyContent: "center",
      }}
    >
      <Text look="label" style={{ fontSize: 15 }}>
        {label}
      </Text>
    </Pressable>
  )
}

/** Something that only exists in development. Dashed, so nobody takes it for the app. */
export function TestButton({ label, style, ...props }: ButtonProps) {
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
          borderColor: colors.faint,
          borderRadius: 22,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      <Text look="label" color={colors.soft} style={{ fontSize: 14 }}>
        {label}
      </Text>
    </Pressable>
  )
}
