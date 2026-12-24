import { useMemo, useRef, useState } from "react"
import { PanResponder, View } from "react-native"
import { useSurface } from "./surface.tsx"

export const SLIDER_THUMB = 28
const THUMB = SLIDER_THUMB

/** Picks a whole number by moving a finger over a line. */
export function Slider({
  label,
  value,
  min,
  max,
  words,
  onChange,
}: {
  label: string
  /** Null until someone moves it. It then starts from the middle. */
  value: number | null
  min: number
  max: number
  /** The value, for screen readers. */
  words: string
  onChange: (value: number) => void
}) {
  const { text, main, line } = useSurface()
  const [width, setWidth] = useState(0)
  const shown = value ?? Math.round((min + max) / 2)
  const way = Math.max(1, width - THUMB)
  const left = ((shown - min) / (max - min)) * way

  // The finger can move on before the screen is drawn again, so it reads the newest.
  const now = useRef({ way, min, max, onChange, from: 0 })
  Object.assign(now.current, { way, min, max, onChange })
  const pan = useMemo(() => {
    const move = (at: number) => {
      const { way, min, max, onChange } = now.current
      const part = Math.min(1, Math.max(0, (at - THUMB / 2) / way))
      onChange(Math.round(min + part * (max - min)))
    }
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // Otherwise the page scrolls away under a finger that isn't quite level.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: ({ nativeEvent }) => {
        now.current.from = nativeEvent.locationX
        move(nativeEvent.locationX)
      },
      onPanResponderMove: (_, { dx }) => move(now.current.from + dx),
    })
  }, [])

  const step = (by: number) => onChange(Math.min(max, Math.max(min, shown + by)))
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: shown, text: words }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={({ nativeEvent }) =>
        step(nativeEvent.actionName === "increment" ? 1 : -1)
      }
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={{ height: 44, justifyContent: "center" }}
      {...pan.panHandlers}
    >
      {/* Nothing in here may catch the finger, or its place would be measured from there. */}
      <View style={{ height: 44, justifyContent: "center", pointerEvents: "none" }}>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: line }} />
        {value !== null && (
          <View
            style={{
              position: "absolute",
              width: left + THUMB / 2,
              height: 4,
              borderRadius: 2,
              backgroundColor: main,
            }}
          />
        )}
        <View
          style={{
            position: "absolute",
            left,
            width: THUMB,
            height: THUMB,
            borderRadius: THUMB / 2,
            backgroundColor: value === null ? text : main,
          }}
        />
      </View>
    </View>
  )
}
