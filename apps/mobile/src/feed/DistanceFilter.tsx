import { FILTER_DISTANCE } from "@tact/api"
import { useEffect, useState } from "react"
import { StyleSheet, View } from "react-native"
import Animated, {
  FadeOut,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { useTexts } from "../texts/useTexts.ts"
import { SmallButton } from "../ui/Button.tsx"
import { HoldsStill } from "../ui/HoldsStill.tsx"
import { Slider } from "../ui/Slider.tsx"
import { Text } from "../ui/Text.tsx"

const FADES = 400

/**
 * Without a location there is no distance. The slider is there all the same, dimmed
 * and behind the button that asks for it, so that it only has to light up.
 */
export function DistanceFilter({
  value,
  hasLocation,
  onLocation,
  onChange,
}: {
  value: number
  hasLocation: boolean
  /** False when the server doesn't get to know a place. */
  onLocation: () => Promise<boolean>
  onChange: (value: number) => void
}) {
  const texts = useTexts()
  const [waiting, setWaiting] = useState(false)
  // Its line stays as high as it was, or everything below would jump.
  const [asked] = useState(!hasLocation)
  const lit = useSharedValue(hasLocation ? 1 : 0)
  useEffect(() => {
    lit.set(withTiming(hasLocation ? 1 : 0, { duration: FADES }))
    if (hasLocation) setWaiting(false)
  }, [hasLocation, lit])
  const appears = useAnimatedStyle(() => ({ opacity: lit.get() }))
  const leaves = useAnimatedStyle(() => ({ opacity: 1 - lit.get() }))
  const lights = useAnimatedStyle(() => ({ opacity: interpolate(lit.get(), [0, 1], [0.35, 1]) }))

  const words =
    value === FILTER_DISTANCE.max ? texts.filters.anyDistance : texts.filters.upTo(value)
  const ask = async () => {
    setWaiting(true)
    // Once it is known, the feed loads again and says so.
    if (!(await onLocation())) setWaiting(false)
  }

  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", minHeight: 28, gap: 16 }}>
        <Text look="heading">{texts.filters.distance}</Text>
        <View style={{ flex: 1, minHeight: 24, justifyContent: "center" }}>
          {asked && (
            <Animated.View aria-hidden={hasLocation} style={leaves}>
              <Text look="small" color="soft" style={{ textAlign: "right" }}>
                {texts.filters.usesLocation}
              </Text>
            </Animated.View>
          )}
          <Animated.View
            aria-hidden={!hasLocation}
            style={[StyleSheet.absoluteFill, { justifyContent: "center" }, appears]}
          >
            <Text look="label" style={{ fontSize: 15, textAlign: "right" }}>
              {words}
            </Text>
          </Animated.View>
        </View>
      </View>
      <View>
        <Animated.View
          aria-hidden={!hasLocation}
          accessibilityElementsHidden={!hasLocation}
          importantForAccessibility={hasLocation ? "auto" : "no-hide-descendants"}
          style={[{ pointerEvents: hasLocation ? "auto" : "none" }, lights]}
        >
          <HoldsStill>
            <Slider
              label={texts.filters.distance}
              value={value}
              min={FILTER_DISTANCE.min}
              max={FILTER_DISTANCE.max}
              words={words}
              onChange={onChange}
            />
          </HoldsStill>
        </Animated.View>
        {!hasLocation && (
          <Animated.View
            exiting={FadeOut.duration(FADES)}
            style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}
          >
            <SmallButton
              label={texts.filters.setDistance}
              main={false}
              waiting={waiting}
              onPress={() => void ask()}
            />
          </Animated.View>
        )}
      </View>
    </View>
  )
}
