import { Text as NativeText, type TextProps } from "react-native"
import { colors, fonts } from "./theme.ts"

const looks = {
  title: { fontFamily: fonts.title, fontSize: 36, lineHeight: 40 },
  body: { fontFamily: fonts.text, fontSize: 16, lineHeight: 22 },
  strong: { fontFamily: fonts.strong, fontSize: 17, lineHeight: 22 },
  small: { fontFamily: fonts.text, fontSize: 14, lineHeight: 19 },
} as const

export function Text({
  look = "body",
  color = colors.ink,
  style,
  ...props
}: TextProps & { look?: keyof typeof looks; color?: string }) {
  return <NativeText {...props} style={[looks[look], { color }, style]} />
}
