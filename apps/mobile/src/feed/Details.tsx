import type { FeedPerson } from "@tact/api"
import type { ReactNode } from "react"
import { useWindowDimensions, View } from "react-native"
import { type InCommon, inCommon, tastesToShow } from "../profile/shared.ts"
import {
  badgeStickers,
  drinkingStickers,
  hereForStickers,
  tasteStickers,
} from "../profile/stickers.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Caption } from "../ui/Caption.tsx"
import { BESIDE, cellWidths, linesOf, WORDS } from "../ui/cellWidth.ts"
import { Hills, Paper } from "../ui/Paper.tsx"
import { Sticker, type StickerName, signSticker } from "../ui/Sticker.tsx"
import { useSurface } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"

/** For the diamond and the heart. */
const BUTTONS = 100

/** Left and right of the papers, and of what is on them. */
const MARGINS = 2 * (18 + 12)

type Item = readonly [sticker: StickerName, words: string]

/** The last page of a person: everything they told about themselves, on three pieces of paper. */
export function Details({
  person,
  own,
  top,
  width,
  height,
}: {
  person: FeedPerson
  own: InCommon
  /** The room that the buttons at the top take. */
  top: number
  width: number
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
  const liked = tastesToShow(own, details).map(
    (each) => [tasteStickers[each], texts.attracts.tastes[each]] as const,
  )
  const said = badges.map((each) => [badgeStickers[each], texts.badges.names[each]] as const)

  // All of it has to fit, because a finger that moves up goes on to the next person.
  const { fontScale } = useWindowDimensions()
  const inside = width - MARGINS
  const rows = [facts, liked, said].flatMap(rowsOf)
  const lines = rows.reduce((sum, row) => sum + linesOf(row.map(wordsOf), inside, fontScale), 0)
  const papers = 80 + 60 + (tastes.length > 0 ? 50 : 0) + (badges.length > 0 ? 80 : 0)
  const room = height - top - BUTTONS - papers - 18 * fontScale * lines
  const size = Math.max(24, Math.min(62, room / Math.max(1, rows.length) - 14))
  const grid = { width: inside, size }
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

const rowsOf = (items: ReadonlyArray<Item>) => {
  const count = inRow(items)
  return Array.from({ length: Math.ceil(items.length / count) }, (_, at) =>
    items.slice(at * count, (at + 1) * count),
  )
}

const wordsOf = ([, words]: Item) => words

const Grid = ({
  items,
  width,
  size,
}: {
  items: ReadonlyArray<Item>
  width: number
  size: number
}) => {
  const { fontScale } = useWindowDimensions()
  return rowsOf(items).map((row) => {
    const words = row.map(wordsOf)
    const lines = linesOf(words, width, fontScale)
    const widths = cellWidths(words, width, inRow(items), lines, fontScale)
    return (
      <View key={row[0]?.[1]} style={{ flexDirection: "row", justifyContent: "center" }}>
        {row.map(([sticker, words], at) => (
          <View
            key={words}
            style={{
              width: widths[at],
              alignItems: "center",
              gap: 4,
              paddingVertical: 4,
              paddingHorizontal: BESIDE,
            }}
          >
            <Sticker name={sticker} height={size} />
            <Caption room={(widths[at] ?? 0) - 2 * BESIDE} size={WORDS} lines={lines}>
              {words}
            </Caption>
          </View>
        ))}
      </View>
    )
  })
}
