import * as Brightness from "expo-brightness"
import { useEffect } from "react"
import { AppState, Platform, Pressable } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Bulb } from "./icons.tsx"
import { Text } from "./Text.tsx"
import { colors } from "./theme.ts"

// One after the other, so that going back can't overtake making it bright.
let queue: Promise<void> = Promise.resolve()
const then = (work: () => Promise<void>) => {
  queue = queue.then(work).catch((error: unknown) => console.warn("No brightness", error))
}

/**
 * For the front camera in a dark room: the screen lights up the face. This makes it
 * as bright as it can be while `on`, and puts it back afterwards and whenever the
 * app is not in front. The screen itself has to be mostly `litColors.ground`.
 */
export const useBrightScreen = (on: boolean) => {
  useEffect(() => {
    if (!on || Platform.OS === "web") return
    let before: number | null = null
    const shine = () =>
      then(async () => {
        before ??= await Brightness.getBrightnessAsync()
        await Brightness.setBrightnessAsync(1)
      })
    const goBack = () =>
      then(async () => {
        if (before === null) return
        const was = before
        before = null
        // Only Android has a brightness of its own for each app.
        if (Platform.OS === "android") await Brightness.restoreSystemBrightnessAsync()
        else await Brightness.setBrightnessAsync(was)
      })
    shine()
    const subscription = AppState.addEventListener("change", (state) =>
      state === "active" ? shine() : goBack(),
    )
    return () => {
      subscription.remove()
      goBack()
    }
  }, [on])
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
        borderColor: on ? colors.onWhite : colors.fieldLine,
        borderRadius: 22,
        backgroundColor: on ? colors.white : colors.label,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Bulb color={on ? colors.onWhite : colors.text} />
      <Text look="label" color={on ? colors.onWhite : colors.text} style={{ fontSize: 15 }}>
        {texts.common.light}
      </Text>
    </Pressable>
  )
}
