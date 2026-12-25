import { type TextProps, useWindowDimensions } from "react-native"
import { sizeToFit } from "./captionFit.ts"
import type { Color } from "./surface.tsx"
import { Text } from "./Text.tsx"

/** Words under a picture. They get smaller before one of them would break in two. */
export function Caption({
  children,
  room,
  size = 15,
  lines = 2,
  ...props
}: {
  children: string
  /** How wide it can be. Null before that is measured. */
  room: number | null
  size?: number
  lines?: number
  color?: Color
} & Pick<TextProps, "numberOfLines" | "adjustsFontSizeToFit">) {
  const { fontScale } = useWindowDimensions()
  const fontSize = room === null ? size : sizeToFit(children, room, size, lines, fontScale)
  return (
    <Text look="label" {...props} style={{ fontSize, lineHeight: size + 4, textAlign: "center" }}>
      {children}
    </Text>
  )
}
