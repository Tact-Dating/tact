import * as Brightness from "expo-brightness"
import { type ReactNode, useEffect, useState } from "react"
import { AppState, Platform, Pressable, StyleSheet } from "react-native"
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { useTexts } from "../texts/useTexts.ts"
import { Bulb } from "./icons.tsx"
import { easeShine, makeShine, SHINES_FOR } from "./shine.ts"
import { Text } from "./Text.tsx"
import { colors, litColors } from "./theme.ts"

const shine = makeShine({
  read: Brightness.getBrightnessAsync,
  set: Brightness.setBrightnessAsync,
  // Only Android has a brightness of its own for each app.
  restore:
    Platform.OS === "android"
      ? Brightness.restoreSystemBrightnessAsync
      : Brightness.setBrightnessAsync,
})
// Not only while a screen needs it: the way back goes on after the screen is closed.
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) =>
    state === "active" ? shine.comeBack() : shine.leave(),
  )
}

/**
 * For the front camera in a dark room: the screen lights up the face. This makes it as
 * bright as it can be while `on`. The screen itself has to be white then, see `Glow`.
 */
export const useBrightScreen = (on: boolean) => {
  useEffect(() => (on && Platform.OS !== "web" ? shine.need() : undefined), [on])
}

/** Lies over what is around the camera, and gets white together with the brightness. */
export function Glow({ on, children }: { on: boolean; children?: ReactNode }) {
  const glow = useSharedValue(on ? 1 : 0)
  useEffect(() => {
    // Only a color, so it is fine for people who turned movement off.
    glow.set(
      withTiming(on ? 1 : 0, {
        duration: SHINES_FOR,
        easing: easeShine,
        reduceMotion: ReduceMotion.Never,
      }),
    )
  }, [on, glow])
  const style = useAnimatedStyle(() => ({ opacity: glow.get() }))
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        { pointerEvents: "none" },
        children === undefined && { backgroundColor: litColors.ground },
        style,
      ]}
    >
      {children}
    </Animated.View>
  )
}

/** Whether words have to be dark already. They change when the screen is halfway there. */
export const useLit = (on: boolean) => {
  const [lit, setLit] = useState(on)
  useEffect(() => {
    const timer = setTimeout(() => setLit(on), SHINES_FOR / 2)
    return () => clearTimeout(timer)
  }, [on])
  return lit
}

/** Stands on the camera picture, or in the corner of a screen. */
export function LightButton({ on, onPress }: { on: boolean; onPress: () => void }) {
  const texts = useTexts()
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      accessibilityLabel={texts.common.light}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        paddingLeft: 12,
        paddingRight: 16,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        // Shows where it is on any background, also on the bright screen itself.
        borderWidth: 1,
        borderColor: on ? colors.ink : colors.paper,
        borderRadius: 22,
        backgroundColor: on ? colors.white : colors.label,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Bulb color={on ? colors.ink : colors.white} />
      <Text look="label" color={on ? colors.ink : colors.white} style={{ fontSize: 15 }}>
        {texts.common.light}
      </Text>
    </Pressable>
  )
}
