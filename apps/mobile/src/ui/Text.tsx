import {
  Text as NativeText,
  Platform,
  StyleSheet,
  type TextProps,
  type TextStyle,
} from "react-native"
import { useLanguage } from "../texts/useTexts.ts"
import { roomAbove } from "./roomAbove.ts"
import { colors, fonts } from "./theme.ts"

const title = (fontSize: number) =>
  ({
    fontFamily: fonts.title,
    fontSize,
    lineHeight: Math.round(fontSize * 1.12),
    letterSpacing: fontSize * -0.032,
    fontVariant: ["lining-nums"],
  }) satisfies TextProps["style"]

const looks = {
  huge: title(42),
  title: title(37),
  /** Titles that change while someone is busy, like in the face check. */
  step: title(32),
  lead: { fontFamily: fonts.text, fontSize: 17, lineHeight: 25 },
  body: { fontFamily: fonts.text, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22 },
  strong: { fontFamily: fonts.strong, fontSize: 16, lineHeight: 22 },
  small: { fontFamily: fonts.text, fontSize: 14, lineHeight: 20 },
} as const

export function Text({
  look = "body",
  color = colors.text,
  style,
  ...props
}: TextProps & { look?: keyof typeof looks; color?: string }) {
  const language = useLanguage()
  const base = looks[look]
  // Cyrillic words are longer and their letters wider. A long one would break in two.
  const narrower = base.fontFamily === fonts.title &&
    (language === "uk" || language === "ru") && {
      fontSize: base.fontSize * 0.9,
    }
  const all = [base, narrower, { color }, style]
  const isTight = Platform.OS === "ios" && base.fontFamily === fonts.title
  return <NativeText {...props} style={isTight ? uncut(all) : all} />
}

const uncut = (style: TextProps["style"]): TextStyle => {
  const flat = StyleSheet.flatten(style) ?? {}
  const { fontSize = 0, lineHeight = 0, marginTop, marginBottom, paddingTop } = flat
  const room = roomAbove(fontSize, lineHeight)
  const plus = (value: TextStyle["margin"], more: number) =>
    (typeof value === "number" ? value : 0) + more
  return {
    ...flat,
    paddingTop: plus(paddingTop, room.padding),
    marginTop: plus(marginTop, room.top),
    marginBottom: plus(marginBottom, room.bottom),
  }
}

/** Something went wrong. Screen readers say it as soon as it appears. */
export function Problem({ text }: { text: string | null }) {
  if (text === null) return null
  return (
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" color={colors.rose}>
      {text}
    </Text>
  )
}
