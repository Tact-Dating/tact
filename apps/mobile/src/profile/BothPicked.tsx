import type { ReactNode } from "react"
import { type StyleProp, View, type ViewStyle } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { PaperHeart } from "../ui/icons.tsx"
import { Paper } from "../ui/Paper.tsx"
import { colors } from "../ui/theme.ts"

/** In degrees. Papers that all lean the same way look printed. */
const TILTS = [-2, 1.6, 1.2, -1.4, 1.8, -1.2]

/** What both picked lies on a paper of its own, with a heart on the corner. */
export function BothPicked({
  words,
  at,
  heart,
  style,
  children,
}: {
  /** What it is, for screen readers. */
  words: string
  /** Where it is among the others. */
  at: number
  /** The size of the heart. */
  heart: number
  style: StyleProp<ViewStyle>
  children: ReactNode
}) {
  const { feed } = useTexts()
  return (
    <View accessible role="img" accessibilityLabel={feed.alsoYours(words)} style={{ flexGrow: 1 }}>
      <Paper
        surface="butter"
        seed={31 + at}
        tilt={TILTS[at % TILTS.length] ?? 0}
        edge={colors.white}
        style={style}
      >
        {children}
        <View
          style={{ position: "absolute", top: -10, right: -4, transform: [{ rotate: "10deg" }] }}
        >
          <PaperHeart size={heart} />
        </View>
      </Paper>
    </View>
  )
}
