import { type ReactNode, useState } from "react"
import { Pressable, type StyleProp, View, type ViewStyle } from "react-native"
import { Caption } from "./Caption.tsx"
import { Sticker, type StickerName } from "./Sticker.tsx"
import { useSurface } from "./surface.tsx"

const GAP = 10
/** Left and right of the words. */
const SIDE = 6

/** A picture with words under it, to pick. */
export function Tile({
  picture,
  label,
  picked,
  one = false,
  disabled = false,
  width,
  height,
  onPress,
}: {
  picture: ReactNode
  label: string
  picked: boolean
  /** Only one of the group can be picked. */
  one?: boolean
  disabled?: boolean
  width: number | `${number}%`
  height?: number
  onPress: () => void
}) {
  const surface = useSurface()
  return (
    <Pressable
      accessibilityRole={one ? "radio" : "checkbox"}
      accessibilityState={{ checked: picked, disabled }}
      aria-checked={picked}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width,
        minHeight: height ?? 0,
        paddingHorizontal: SIDE,
        paddingVertical: 10,
        borderRadius: 18,
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        backgroundColor: picked ? surface.main : surface.tile,
        opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
      })}
    >
      {picture}
      <Caption
        room={typeof width === "number" ? width - 2 * SIDE : null}
        color={picked ? "onMain" : "text"}
      >
        {label}
      </Caption>
    </Pressable>
  )
}

/** Things to pick, with a sticker each, two or three in a row. */
export function Tiles<Each extends string>({
  offered,
  picked,
  max = Number.POSITIVE_INFINITY,
  one = false,
  columns = 2,
  stickers,
  words,
  onPick,
  style,
}: {
  offered: ReadonlyArray<Each>
  /** Also those from another group, when all groups together are one answer. */
  picked: ReadonlyArray<Each>
  /** With so many picked, the others can't be added. */
  max?: number
  /** Picking another one takes the first back. */
  one?: boolean
  columns?: 2 | 3
  stickers: Readonly<Record<Each, StickerName>>
  words: Readonly<Record<Each, string>>
  onPick: (picked: ReadonlyArray<Each>) => void
  style?: StyleProp<ViewStyle>
}) {
  const [width, setWidth] = useState(0)
  const isFull = !one && picked.length >= max
  const each = (width - (columns - 1) * GAP) / columns
  return (
    <View
      onLayout={({ nativeEvent }) => setWidth(Math.floor(nativeEvent.layout.width))}
      style={[{ flexDirection: "row", flexWrap: "wrap", gap: GAP, marginTop: 24 }, style]}
    >
      {offered.map((offer) => {
        const isPicked = picked.includes(offer)
        return (
          <Tile
            key={offer}
            picture={<Sticker name={stickers[offer]} height={columns === 2 ? 72 : 62} />}
            label={words[offer]}
            picked={isPicked}
            one={one}
            disabled={isFull && !isPicked}
            // Before the first measure it is only a little off.
            width={width === 0 ? (columns === 2 ? "48%" : "31%") : each}
            height={columns === 2 ? 128 : 118}
            onPress={() =>
              onPick(
                one
                  ? [offer]
                  : isPicked
                    ? picked.filter((other) => other !== offer)
                    : [...picked, offer],
              )
            }
          />
        )
      })}
    </View>
  )
}
