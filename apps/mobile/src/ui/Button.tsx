import type { ReactNode } from "react"
import { Pressable, type PressableProps, type StyleProp, View, type ViewStyle } from "react-native"
import { EdgeLine } from "./EdgeLine.tsx"
import { ArrowDown } from "./icons.tsx"
import { type Color, useSurface } from "./surface.tsx"
import { Text } from "./Text.tsx"

interface ButtonProps extends Omit<PressableProps, "style" | "children"> {
  readonly label: string
  readonly style?: StyleProp<ViewStyle>
}

const pressedOpacity = (pressed: boolean) => (pressed ? 0.7 : 1)

interface LargeButtonProps extends ButtonProps {
  readonly icon?: ReactNode
  /**
   * Stands instead of the label while the button does what it says, like "Saving". A line
   * runs round the button, and it can't be pressed again.
   */
  readonly waiting?: string | false
}

/** The large buttons at the bottom of a screen. Use `MainButton` or `SecondButton`. */
function LargeButton({
  label,
  icon,
  style,
  main,
  waiting = false,
  ...props
}: LargeButtonProps & { main: boolean }) {
  const surface = useSurface()
  const isWaiting = waiting !== false
  const disabled = isWaiting || props.disabled === true
  const [background, text] = disabled
    ? [surface.off, "onOff" as const]
    : main
      ? [surface.main, "onMain" as const]
      : [surface.second, "onSecond" as const]
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      disabled={disabled}
      accessibilityState={{ disabled, busy: isWaiting }}
      style={({ pressed }) => [
        {
          minHeight: 56,
          borderRadius: 28,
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
      {!isWaiting && icon}
      <Text
        look="strong"
        color={text}
        accessibilityLiveRegion={isWaiting ? "polite" : "none"}
        style={{ flexShrink: 1, textAlign: "center" }}
      >
        {isWaiting ? waiting : label}
      </Text>
      {isWaiting && <RunningLine radius={28} />}
    </Pressable>
  )
}

/** Goes on the edge of a button that waits, over what is behind it. */
const RunningLine = ({ radius }: { radius: number }) => (
  <View style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
    <EdgeLine radius={radius} thickness={2} />
  </View>
)

/** The one main action on a screen. */
export const MainButton = (props: LargeButtonProps) => <LargeButton {...props} main />

/** Another way forward, next to the main one or instead of it. */
export const SecondButton = (props: LargeButtonProps) => <LargeButton {...props} main={false} />

/** An action that belongs to one line of a list, or to a note. */
export function SmallButton({
  label,
  waiting = false,
  main = true,
  style,
  ...props
}: ButtonProps & { waiting?: boolean; main?: boolean }) {
  const surface = useSurface()
  const off = waiting || props.disabled === true
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: waiting, disabled: off }}
      {...props}
      disabled={off}
      style={({ pressed }) => [
        {
          minHeight: 46,
          borderRadius: 23,
          paddingHorizontal: 18,
          paddingVertical: 6,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: off ? surface.off : main ? surface.main : surface.second,
          opacity: pressedOpacity(pressed),
        },
        style,
      ]}
    >
      <Text
        look="label"
        color={off ? "onOff" : main ? "onMain" : "onSecond"}
        style={{ textAlign: "center" }}
      >
        {label}
      </Text>
      {waiting && <RunningLine radius={23} />}
    </Pressable>
  )
}

/** Leaves or skips, or does something less important than the buttons. */
export function LinkButton({
  label,
  style,
  danger = false,
  color = danger ? "danger" : "text",
  ...props
}: ButtonProps & { danger?: boolean; color?: Color }) {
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
      <Text look="label" color={color} style={{ fontSize: 15, textDecorationLine: "underline" }}>
        {label}
      </Text>
    </Pressable>
  )
}

/**
 * The link under the buttons, last on a screen or a sheet. On a screen it is mostly the way
 * out; a sheet has its handle for that. The screen and the sheet keep the space under it. Between it and the button above belong 8 points.
 */
export const BottomLink = (
  props: Omit<ButtonProps, "style"> & { danger?: boolean; color?: Color },
) => <LinkButton {...props} style={{ alignSelf: "center" }} />

/** Something to pick, alone or with others. */
export function Choice({
  label,
  picked,
  one = false,
  wide = false,
  onPress,
}: {
  label: string
  picked: boolean
  /** Only one of the group can be picked. */
  one?: boolean
  /** A whole sentence, on a line of its own. */
  wide?: boolean
  onPress: () => void
}) {
  const surface = useSurface()
  // A sentence that is picked stands on white paper, so that the main button stays the only yellow one.
  const onPaper = wide && surface.dark
  const [background, ink] = !picked
    ? [surface.choice, "text" as const]
    : onPaper
      ? [surface.second, "onSecond" as const]
      : [surface.main, "onMain" as const]
  const line = picked ? background : onPaper ? "rgba(255,255,255,0.5)" : surface.choiceLine
  return (
    <Pressable
      accessibilityRole={one ? "radio" : "checkbox"}
      accessibilityState={{ checked: picked }}
      aria-checked={picked}
      onPress={onPress}
      style={{
        minHeight: wide ? 54 : 44,
        paddingHorizontal: wide ? 20 : 16,
        paddingVertical: wide ? 10 : 6,
        borderWidth: 1,
        borderColor: line,
        borderRadius: wide ? 27 : 22,
        backgroundColor: background,
        justifyContent: "center",
      }}
    >
      <Text look="label" color={ink} style={{ fontSize: 15 }}>
        {label}
      </Text>
    </Pressable>
  )
}

/** The last one among choices, for a sheet with all of them. */
export function MoreChoices({
  label,
  accessibilityLabel,
  onPress,
}: {
  label: string
  accessibilityLabel: string
  onPress: () => void
}) {
  const surface = useSurface()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        paddingLeft: 16,
        paddingRight: 12,
        paddingVertical: 6,
        borderWidth: 1,
        borderColor: surface.choiceLine,
        borderRadius: 22,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Text look="label" style={{ fontSize: 15 }}>
        {label}
      </Text>
      <ArrowDown />
    </Pressable>
  )
}

/** Something that only exists in development. Dashed, so nobody takes it for the app. */
export function TestButton({ label, style, ...props }: ButtonProps) {
  const { soft } = useSurface()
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
          borderColor: soft,
          borderRadius: 22,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      <Text look="label" color="soft" style={{ fontSize: 14 }}>
        {label}
      </Text>
    </Pressable>
  )
}
