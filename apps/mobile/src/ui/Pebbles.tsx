import { Pressable, View } from "react-native"
import { Drawing, type Lines } from "./Drawing.tsx"
import { Text } from "./Text.tsx"
import { colors } from "./theme.ts"

/** No two next to each other have the same shape or height. */
const SHAPES = [
  [52, 42, 40, 46],
  [42, 50, 48, 40],
  [48, 42, 50, 38],
  [40, 52, 42, 50],
] as const
const LOWER = [0, 20, 6] as const

/** Things to pick, three in a row. */
export function Pebbles<Each extends string>({
  offered,
  picked,
  max = offered.length,
  drawings,
  words,
  onPick,
}: {
  offered: ReadonlyArray<Each>
  picked: ReadonlyArray<Each>
  /** With so many picked, the others can't be added. */
  max?: number
  drawings: Readonly<Record<Each, Lines>>
  words: Readonly<Record<Each, string>>
  onPick: (picked: ReadonlyArray<Each>) => void
}) {
  const isFull = picked.length >= max
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 14, marginTop: 22 }}>
      {offered.map((each, at) => {
        const isPicked = picked.includes(each)
        const disabled = isFull && !isPicked
        const [topLeft, topRight, bottomRight, bottomLeft] = SHAPES[at % 4] ?? SHAPES[0]
        return (
          <Pressable
            key={each}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isPicked, disabled }}
            aria-checked={isPicked}
            disabled={disabled}
            onPress={() =>
              onPick(isPicked ? picked.filter((other) => other !== each) : [...picked, each])
            }
            style={{
              width: "33.33%",
              alignItems: "center",
              gap: 9,
              paddingHorizontal: 2,
              marginTop: LOWER[at % 3] ?? 0,
              opacity: disabled ? 0.5 : 1,
            }}
          >
            <View
              style={{
                width: "94%",
                maxWidth: 98,
                height: 92,
                alignItems: "center",
                justifyContent: "center",
                borderTopLeftRadius: topLeft,
                borderTopRightRadius: topRight,
                borderBottomRightRadius: bottomRight,
                borderBottomLeftRadius: bottomLeft,
                backgroundColor: isPicked ? colors.burgundy : colors.field,
              }}
            >
              <Drawing lines={drawings[each]} size={58} />
            </View>
            <Text look="label" style={{ fontSize: 14, lineHeight: 18, textAlign: "center" }}>
              {words[each]}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}
