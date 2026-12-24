import { Text as NativeText, type TextProps } from "react-native"
import { colors, fonts } from "./theme.ts"

const looks = {
  huge: { fontFamily: fonts.title, fontSize: 54, lineHeight: 54, letterSpacing: -1 },
  big: { fontFamily: fonts.title, fontSize: 46, lineHeight: 46, letterSpacing: -0.9 },
  title: { fontFamily: fonts.title, fontSize: 36, lineHeight: 40 },
  sheet: { fontFamily: fonts.title, fontSize: 30, lineHeight: 33 },
  lead: { fontFamily: fonts.text, fontSize: 17, lineHeight: 25 },
  body: { fontFamily: fonts.text, fontSize: 16, lineHeight: 22 },
  strong: { fontFamily: fonts.strong, fontSize: 17, lineHeight: 22 },
  small: { fontFamily: fonts.text, fontSize: 14, lineHeight: 20 },
} as const

export function Text({
  look = "body",
  color = colors.ink,
  style,
  ...props
}: TextProps & { look?: keyof typeof looks; color?: string }) {
  return <NativeText {...props} style={[looks[look], { color }, style]} />
}

/** Something went wrong. Screen readers say it as soon as it appears. */
export function Problem({ dark = false, text }: { dark?: boolean; text: string | null }) {
  if (text === null) return null
  return (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      color={dark ? colors.coral : colors.danger}
    >
      {text}
    </Text>
  )
}
