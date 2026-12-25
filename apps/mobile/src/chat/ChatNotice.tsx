import type { ReactNode } from "react"
import { View } from "react-native"
import { WaitClock } from "../ui/icons.tsx"
import { Paper } from "../ui/Paper.tsx"
import { Sticker, type StickerName } from "../ui/Sticker.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** A yellow note over the field of a chat, about something that waits for an answer. */
export const ChatNotice = ({
  sticker,
  clock = false,
  over,
  title,
  text,
  children,
}: {
  sticker?: StickerName
  /** Something waits for the internet. */
  clock?: boolean
  /** Small, over the title. */
  over?: string
  title: string
  text?: string
  /** The buttons. */
  children?: ReactNode
}) => (
  <Paper
    surface="butter"
    seed={14}
    tilt={-0.8}
    style={{ paddingTop: 16, paddingHorizontal: 18, paddingBottom: 18, gap: 14 }}
  >
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      {sticker !== undefined && <Sticker name={sticker} height={48} />}
      {clock && <WaitClock size={26} color={colors.ink} />}
      <View style={{ flex: 1 }}>
        {over !== undefined && (
          <Text look="label" style={{ marginBottom: 2, fontSize: 15 }}>
            {over}
          </Text>
        )}
        <Text look="heading" accessibilityRole="header">
          {title}
        </Text>
        {text !== undefined && (
          <Text style={{ fontSize: 15, lineHeight: 21, marginTop: 4 }}>{text}</Text>
        )}
      </View>
    </View>
    {children !== undefined && (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{children}</View>
    )}
  </Paper>
)
