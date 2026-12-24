import {
  Text as NativeText,
  Platform,
  StyleSheet,
  type TextProps,
  type TextStyle,
} from "react-native"
import { useLanguage } from "../texts/useTexts.ts"
import { roomAbove } from "./roomAbove.ts"
import { type Color, useColor } from "./surface.tsx"
import { fonts, titleFont } from "./theme.ts"

const title = (fontSize: number) =>
  ({
    fontFamily: fonts.title,
    fontSize,
    lineHeight: Math.round(fontSize * 1.09),
    letterSpacing: fontSize * -0.012,
    fontVariant: ["lining-nums"],
  }) satisfies TextProps["style"]

const looks = {
  huge: title(44),
  title: title(40),
  /** Titles that change while someone is busy, like in the face check, and in sheets. */
  step: title(35),
  /** Over a part of a screen, and on a note. */
  heading: title(24),
  /** One line of a list. */
  item: title(21),
  lead: { fontFamily: fonts.text, fontSize: 17, lineHeight: 25 },
  body: { fontFamily: fonts.text, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: fonts.strong, fontSize: 16, lineHeight: 22 },
  strong: { fontFamily: fonts.strong, fontSize: 17, lineHeight: 23 },
  small: { fontFamily: fonts.text, fontSize: 14, lineHeight: 20 },
} as const

export function Text({
  look = "body",
  color = "text",
  style,
  ...props
}: TextProps & { look?: keyof typeof looks; color?: Color }) {
  const language = useLanguage()
  const base = looks[look]
  const isTitle = base.fontFamily === fonts.title
  const cyrillic = language === "uk" || language === "ru"
  // Cyrillic words are longer and their letters wider. A long one would break in two.
  const own = isTitle && {
    fontFamily: titleFont(String(props.children), cyrillic),
    ...(cyrillic && { fontSize: base.fontSize * 0.9 }),
  }
  const all = [base, own, { color: useColor(color) }, style]
  const isTight = Platform.OS === "ios" && isTitle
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
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" color="danger">
      {text}
    </Text>
  )
}
