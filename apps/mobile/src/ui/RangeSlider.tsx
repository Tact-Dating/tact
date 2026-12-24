import { useMemo, useRef, useState } from "react"
import { PanResponder, View } from "react-native"
import { SLIDER_THUMB as THUMB } from "./Slider.tsx"
import { useSurface } from "./surface.tsx"

export type Range = readonly [from: number, to: number]

/** Picks two whole numbers on one line. A finger moves the end that is closer to it. */
export function RangeSlider({
  labels,
  value,
  min,
  max,
  words,
  onChange,
}: {
  /** What each end is, for screen readers. */
  labels: readonly [from: string, to: string]
  value: Range
  min: number
  max: number
  words: (value: number) => string
  onChange: (value: Range) => void
}) {
  const { main, line } = useSurface()
  const [width, setWidth] = useState(0)
  const way = Math.max(1, width - THUMB)
  const place = (at: number) => ((at - min) / (max - min)) * way

  // The finger can move on before the screen is drawn again, so it reads the newest.
  const now = useRef({ way, min, max, value, onChange, from: 0, end: 0 as 0 | 1 })
  Object.assign(now.current, { way, min, max, value, onChange })
  const pan = useMemo(() => {
    const valueAt = (x: number) => {
      const { way, min, max } = now.current
      return Math.round(min + Math.min(1, Math.max(0, (x - THUMB / 2) / way)) * (max - min))
    }
    const move = (x: number) => {
      const { value, end, onChange } = now.current
      const next = valueAt(x)
      onChange(
        end === 0 ? [Math.min(next, value[1]), value[1]] : [value[0], Math.max(next, value[0])],
      )
    }
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: ({ nativeEvent }) => {
        const { value } = now.current
        const x = nativeEvent.locationX
        const next = valueAt(x)
        now.current.from = x
        // When both ends are in one place, the side of the finger decides.
        const [low, high] = [Math.abs(next - value[0]), Math.abs(next - value[1])]
        now.current.end = low < high || (low === high && next < value[0]) ? 0 : 1
        move(x)
      },
      onPanResponderMove: (_, { dx }) => move(now.current.from + dx),
    })
  }, [])

  const step = (end: 0 | 1, by: number) => {
    const [from, to] = value
    onChange(
      end === 0
        ? [Math.min(to, Math.max(min, from + by)), to]
        : [from, Math.max(from, Math.min(max, to + by))],
    )
  }
  return (
    <View
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={{ height: 44, justifyContent: "center" }}
      {...pan.panHandlers}
    >
      {/* Nothing in here may catch the finger, or its place would be measured from there. */}
      <View style={{ height: 44, justifyContent: "center", pointerEvents: "none" }}>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: line }} />
        <View
          style={{
            position: "absolute",
            left: place(value[0]) + THUMB / 2,
            width: place(value[1]) - place(value[0]),
            height: 4,
            backgroundColor: main,
          }}
        />
        {([0, 1] as const).map((end) => (
          <View
            key={end}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={labels[end]}
            accessibilityValue={{ min, max, now: value[end], text: words(value[end]) }}
            accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
            onAccessibilityAction={({ nativeEvent }) =>
              step(end, nativeEvent.actionName === "increment" ? 1 : -1)
            }
            style={{
              position: "absolute",
              left: place(value[end]),
              width: THUMB,
              height: THUMB,
              borderRadius: THUMB / 2,
              backgroundColor: main,
            }}
          />
        ))}
      </View>
    </View>
  )
}
