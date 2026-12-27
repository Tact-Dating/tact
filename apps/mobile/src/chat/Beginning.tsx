import type { ChatSummary } from "@tact/api"
import { useWindowDimensions, View } from "react-native"
import { BothPicked } from "../profile/BothPicked.tsx"
import { type InCommon, inCommon, nothing, tastesToShow } from "../profile/shared.ts"
import { hereForStickers, tasteStickers } from "../profile/stickers.ts"
import { useShownName, useTexts } from "../texts/useTexts.ts"
import { Caption } from "../ui/Caption.tsx"
import { WORDS } from "../ui/cellWidth.ts"
import { PersonPhoto } from "../ui/Person.tsx"
import { Sticker } from "../ui/Sticker.tsx"
import { Text } from "../ui/Text.tsx"

/** As many as fit next to each other. */
const MOST = 3
const WIDTH = 104
const GAP = 12
/** Left and right of the words, so that they don't touch the torn edge. */
const BESIDE = 10
/** Left and right of all of it, together with what the list leaves. */
const MARGINS = 48
const PAPER = {
  flexGrow: 1,
  alignItems: "center",
  gap: 4,
  paddingVertical: 8,
  paddingHorizontal: BESIDE,
} as const

/** Where every chat starts: who it is, and something to begin with. The messages come under it. */
export function Beginning({
  chat: { peer, photo, about },
  own,
}: {
  chat: ChatSummary
  own: InCommon
}) {
  const texts = useTexts()
  const shown = useShownName()
  const window = useWindowDimensions()
  const width = Math.min(WIDTH, Math.floor((window.width - MARGINS - (MOST - 1) * GAP) / MOST))
  const theirs = about ?? nothing
  const { hope } = inCommon(own, theirs)
  const both = [
    ...(hope === null ? [] : [[hereForStickers[hope], texts.feed.hereFor[hope]] as const]),
    ...tastesToShow(own, theirs)
      .filter(({ isShared }) => isShared)
      .map(({ taste }) => [tasteStickers[taste], texts.attracts.tastes[taste]] as const),
  ].slice(0, MOST)
  return (
    <View style={{ alignItems: "center", gap: 18, paddingHorizontal: 8, paddingVertical: 20 }}>
      <View accessible accessibilityRole="image" accessibilityLabel={shown(peer.name)}>
        <PersonPhoto width={196} height={246} photo={photo} />
      </View>
      {about !== null && about.line !== "" && (
        <Text
          look="step"
          style={{ fontSize: 28, lineHeight: 32, textAlign: "center", paddingHorizontal: 8 }}
        >
          {about.line}
        </Text>
      )}
      {both.length > 0 && (
        <View style={{ flexDirection: "row", gap: GAP, marginTop: 6 }}>
          {both.map(([sticker, words], at) => (
            <View key={words} style={{ width }}>
              <BothPicked words={words} at={at} heart={28} style={PAPER}>
                <Sticker name={sticker} height={56} />
                <Caption room={width - 2 * BESIDE} size={WORDS} lines={2}>
                  {words}
                </Caption>
              </BothPicked>
            </View>
          ))}
        </View>
      )}
    </View>
  )
}
