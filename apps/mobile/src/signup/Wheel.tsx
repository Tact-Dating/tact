import { useEffect, useRef, useState } from "react"
import {
  Platform,
  Pressable,
  ScrollView,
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
    <ScrollView
      ref={list}
      showsVerticalScrollIndicator={false}
      nestedScrollEnabled
      snapToInterval={ROW}
      decelerationRate="fast"
      scrollEventThrottle={16}
      onScroll={({ nativeEvent }) => settle(Math.round(nativeEvent.contentOffset.y / ROW))}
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
      {all.map((text, row) => {
        const away = Math.abs(row - middle)
        return (
          <Pressable
            key={text}
            onPress={() => turnTo(row)}
            style={[
              { height: ROW, alignItems: "center", justifyContent: "center" },
              onWeb({ scrollSnapAlign: "center" }),
            ]}
          >
            <Text
              look="title"
              color={away === 0 ? colors.sun : night.quiet}
              numberOfLines={1}
              style={{
                fontSize: away === 0 ? big : big * 0.78,
                fontVariant: ["lining-nums"],
                opacity: away === 2 ? 0.35 : 1,
              }}
            >
              {text}
            </Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}
