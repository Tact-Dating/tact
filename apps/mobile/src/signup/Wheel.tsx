import { type ComponentProps, memo, useEffect, useRef, useState } from "react"
import {
  Animated,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  type ScrollViewInstance,
  useWindowDimensions,
  type ViewStyle,
} from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Text } from "../ui/Text.tsx"
import { colors, night } from "../ui/theme.ts"

const ROW = 56
export const WHEEL_HEIGHT = ROW * 5

// Browsers don't know snapToInterval, but they can snap with styles.
const onWeb = (style: Record<string, string>) =>
  Platform.OS === "web" ? (style as unknown as ViewStyle) : undefined

/** A list that turns and stops with one row in the middle. The first row is its name. */
export function Wheel({
  name,
  rows,
  start,
  onChange,
}: {
  name: string
  rows: ReadonlyArray<string>
  /** Row 0 is the name, so row 1 is the first real one. */
  start: number
  onChange: (row: number) => void
}) {
  const texts = useTexts()
  const [middle, setMiddle] = useState(start)
  // "Septiembre" has to fit between the other two wheels.
  const big = useWindowDimensions().width < 360 ? 21 : 32
  const list = useRef<ScrollViewInstance>(null)
  const [turned] = useState(() => new Animated.Value(start * ROW))
  const all = [name, ...rows]

  const settle = (row: number) => {
    if (row === middle) return
    setMiddle(row)
    onChange(row)
  }
  const turnTo = (row: number) => {
    const next = Math.max(0, Math.min(rows.length, row))
    list.current?.scrollTo({ y: next * ROW, animated: true })
  }

  // Android ignores contentOffset until the rows are laid out.
  useEffect(() => {
    const timer = setTimeout(() => list.current?.scrollTo({ y: start * ROW, animated: false }))
    return () => clearTimeout(timer)
  }, [start])

  return (
    <Animated.ScrollView
      ref={list}
      showsVerticalScrollIndicator={false}
      nestedScrollEnabled
      snapToInterval={ROW}
      decelerationRate="fast"
      scrollEventThrottle={16}
      onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: turned } } }], {
        useNativeDriver: Platform.OS !== "web",
        listener: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) =>
          settle(Math.round(nativeEvent.contentOffset.y / ROW)),
      })}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={name}
      accessibilityValue={{ text: middle === 0 ? texts.born.notChosen : all[middle] }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={({ nativeEvent }) =>
        turnTo(middle + (nativeEvent.actionName === "increment" ? 1 : -1))
      }
      style={[{ height: WHEEL_HEIGHT }, onWeb({ scrollSnapType: "y mandatory" })]}
      contentContainerStyle={{ paddingVertical: ROW * 2 }}
    >
      {all.map((text, row) => (
        <Pressable
          key={text}
          onPress={() => turnTo(row)}
          style={[
            { height: ROW, alignItems: "center", justifyContent: "center" },
            onWeb({ scrollSnapAlign: "center" }),
          ]}
        >
          <RowText text={text} row={row} size={big} turned={turned} />
        </Pressable>
      ))}
    </Animated.ScrollView>
  )
}

/**
 * Grows and turns yellow little by little on its way to the middle. A phone can't
 * animate the color of a text smoothly, so a yellow copy fades in over the quiet one.
 * It must not render again while the wheel turns: React would put old values back.
 */
const RowText = memo(function RowText({
  text,
  row,
  size,
  turned,
}: {
  text: string
  row: number
  size: number
  turned: Animated.Value
}) {
  /** A value for a row that is 0, 1, 2... rows away from the middle, and all between. */
  const byDistance = (stops: ReadonlyArray<readonly [away: number, value: number]>) => {
    const above = stops.filter(([away]) => away > 0).reverse()
    return turned.interpolate({
      inputRange: [
        ...above.map(([away]) => (row - away) * ROW),
        ...stops.map(([away]) => (row + away) * ROW),
      ],
      outputRange: [...above, ...stops].map(([, value]) => value),
      extrapolate: "clamp",
    })
  }
  const look = {
    look: "title",
    numberOfLines: 1,
    style: { fontSize: size, fontVariant: ["lining-nums"] },
  } satisfies ComponentProps<typeof Text>

  return (
    <Animated.View
      style={{
        opacity: byDistance([
          [0, 1],
          [1, 1],
          [2, 0.35],
        ]),
        transform: [
          {
            scale: byDistance([
              [0, 1],
              [1, 0.78],
            ]),
          },
        ],
      }}
    >
      {/* Gone in the middle, or its edges would show around the yellow copy. */}
      <Animated.View
        style={{
          opacity: byDistance([
            [0, 0],
            [0.3, 1],
          ]),
        }}
      >
        <Text {...look} color={night.quiet}>
          {text}
        </Text>
      </Animated.View>
      <Animated.View
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          opacity: byDistance([
            [0, 1],
            [1, 0],
          ]),
        }}
      >
        <Text {...look} color={colors.sun}>
          {text}
        </Text>
      </Animated.View>
    </Animated.View>
  )
})
