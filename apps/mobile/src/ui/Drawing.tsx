import Svg, { Path } from "react-native-svg"
import { colors } from "./theme.ts"

/** Two sets of lines on a field of 48 by 48: the cream ones, and thinner ones in gold. */
export type Lines = readonly [main: string, gold: string]

/** The small drawings that go with an answer. The words are always next to it. */
export function Drawing({
  lines,
  size,
  main = colors.text,
  gold = colors.gold,
}: {
  lines: Lines
  size: number
  main?: string
  gold?: string
}) {
  // The same thickness on the screen, whatever the size.
  const width = (1.55 * 48) / size
  const line = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" style={{ flexShrink: 0 }}>
      <Path d={lines[1]} stroke={gold} strokeWidth={width * 0.75} {...line} />
      <Path d={lines[0]} stroke={main} strokeWidth={width} {...line} />
    </Svg>
  )
}
