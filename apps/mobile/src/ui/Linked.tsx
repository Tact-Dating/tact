import type { ComponentProps } from "react"
import { type Piece, piecesOf } from "../legal/read.ts"
import { Text } from "./Text.tsx"
import { fonts } from "./theme.ts"

/** Text with words in it that can be pressed, written `[like this](link)`. */
export function Linked({
  text,
  onLink,
  ...props
}: Omit<ComponentProps<typeof Text>, "children"> & {
  text: string | ReadonlyArray<Piece>
  onLink: (link: string) => void
}) {
  const { look, color } = props
  const same = { ...(look && { look }), ...(color && { color }) }
  return (
    <Text {...props}>
      {(typeof text === "string" ? piecesOf(text) : text).map(({ text, strong, link }, at) =>
        link === undefined ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: the pieces never change their places
          <Text key={at} {...same} style={strong && { fontFamily: fonts.strong }}>
            {text}
          </Text>
        ) : (
          <Text
            // biome-ignore lint/suspicious/noArrayIndexKey: the pieces never change their places
            key={at}
            {...same}
            accessibilityRole="link"
            onPress={() => onLink(link)}
            style={{ textDecorationLine: "underline" }}
          >
            {text}
          </Text>
        ),
      )}
    </Text>
  )
}
