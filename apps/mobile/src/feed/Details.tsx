import type { FeedPerson } from "@tact/api"
import type { ReactNode } from "react"
import { View } from "react-native"
import { type InCommon, inCommon } from "../profile/shared.ts"
import {
  badgeStickers,
  drinkingStickers,
  hereForStickers,
  tasteStickers,
} from "../profile/stickers.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Hills, Paper } from "../ui/Paper.tsx"
import { Sticker, type StickerName, signSticker } from "../ui/Sticker.tsx"
import { useSurface } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"

/** For the diamond and the heart. */
const BUTTONS = 100

type Item = readonly [sticker: StickerName, words: string]

/** The last page of a person: everything they told about themselves, on three pieces of paper. */
export function Details({
  person,
  own,
  top,
  height,
}: {
  person: FeedPerson
  own: InCommon
  /** The room that the buttons at the top take. */
  top: number
  height: number
}) {
  const texts = useTexts()
  const { ground } = useSurface()
  const { age, badges, details, sign } = person
  const { drinking, hereFor, tastes, languages } = details
  const { hope, taste: shared } = inCommon(own, details)
  const facts: ReadonlyArray<Item> = [
    ...(details.height === null
      ? []
      : [["height", texts.basics.centimeters(details.height)] as const]),
    ...(languages.length === 0
      ? []
      : [["languages", languages.map((each) => each.toUpperCase()).join(", ")] as const]),
    ...(drinking === null
      ? []
      : [[drinkingStickers[drinking], texts.feed.drinking[drinking]] as const]),
    ...(sign === null ? [] : [[signSticker(sign), texts.basics.signs[sign]] as const]),
  ]
  const liked = tastes.map((each) => [tasteStickers[each], texts.attracts.tastes[each]] as const)
  const said = badges.map((each) => [badgeStickers[each], texts.badges.names[each]] as const)

  // All of it has to fit, because a finger that moves up goes on to the next person.
  const rows = [facts, liked, said].reduce(
    (sum, each) => sum + Math.ceil(each.length / inRow(each)),
    0,
  )
  const papers = 80 + 60 + (tastes.length > 0 ? 50 : 0) + (badges.length > 0 ? 80 : 0)
  const room = (height - top - BUTTONS - papers) / Math.max(1, rows)
  const wordLines = room > 84 ? 2 : 1
  const size = Math.max(24, Math.min(62, room - 14 - 18 * wordLines))
  const grid = { size, wordLines }
  return (
    <View style={{ flex: 1, backgroundColor: ground }}>
      <Hills />
      <View style={{ paddingTop: top, paddingHorizontal: 18, gap: 14 }}>
        <Paper
          surface="butter"
          seed={21}
          tilt={-1.2}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 14,
            paddingVertical: 12,
            paddingHorizontal: 18,
          }}
        >
          <Sticker
            name={hereFor ? hereForStickers[hereFor] : shared ? tasteStickers[shared] : "bubbles"}
            height={56}
          />
          <View style={{ flex: 1 }}>
            <Text look="heading" accessibilityRole="header">
              {hope
                ? texts.feed.bothHereFor[hope]
                : hereFor
                  ? texts.feed.hereFor[hereFor]
                  : String(age)}
            </Text>
            {shared && (
              <Text style={{ fontSize: 15, lineHeight: 20, marginTop: 2 }}>
                {texts.feed.both[shared]}
              </Text>
            )}
          </View>
        </Paper>
        {facts.length + liked.length > 0 && (
          <Paper surface="paper" seed={22} style={{ paddingVertical: 16, paddingHorizontal: 12 }}>
            <Grid items={facts} {...grid} />
            {liked.length > 0 && (
              <>
                <Heading>{texts.feed.attracts}</Heading>
                <Grid items={liked} {...grid} />
              </>
            )}
          </Paper>
        )}
        {said.length > 0 && (
          <Paper
            surface="sky"
            seed={23}
            tilt={0.8}
            style={{ paddingTop: 6, paddingBottom: 10, paddingHorizontal: 12 }}
          >
            <Heading>{texts.feed.said}</Heading>
            <Grid items={said} {...grid} />
          </Paper>
        )}
      </View>
    </View>
  )
}

const Heading = ({ children }: { children: ReactNode }) => (
  <Text
    look="heading"
    accessibilityRole="header"
    style={{ marginTop: 6, marginBottom: 6, textAlign: "center" }}
  >
    {children}
  </Text>
)

/** Four stand in one row rather than one alone in a second. */
const inRow = (items: ReadonlyArray<Item>) => (items.length === 4 ? 4 : 3)

const Grid = ({
  items,
  size,
  wordLines,
}: {
  items: ReadonlyArray<Item>
  size: number
  wordLines: number
}) => (
  <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center" }}>
    {items.map(([sticker, words]) => (
      <View
        key={words}
        style={{
          width: `${Math.floor(100 / inRow(items))}%`,
          alignItems: "center",
          gap: 4,
          paddingVertical: 4,
          paddingHorizontal: 2,
        }}
      >
        <Sticker name={sticker} height={size} />
        <Text
          look="label"
          numberOfLines={wordLines}
          adjustsFontSizeToFit
          style={{ fontSize: 14, lineHeight: 18, textAlign: "center" }}
        >
          {words}
        </Text>
      </View>
    ))}
  </View>
)
