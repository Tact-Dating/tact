import { View } from "react-native"

/** How loud someone was, each from 0 to 1. The ones that were not heard yet are pale. */
export function Bars({
  levels,
  color,
  heard = 1,
}: {
  levels: ReadonlyArray<number>
  color: string
  /** From 0 to 1. */
  heard?: number
}) {
  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={{
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 3,
        height: 26,
        overflow: "hidden",
      }}
    >
      {levels.map((level, place) => (
        <View
          // biome-ignore lint/suspicious/noArrayIndexKey: a bar is nothing but its place
          key={place}
          style={{
            flexShrink: 1,
            width: 3,
            height: 4 + level * 22,
            borderRadius: 2,
            backgroundColor: color,
            opacity: place < heard * levels.length ? 1 : 0.4,
          }}
        />
      ))}
    </View>
  )
}
