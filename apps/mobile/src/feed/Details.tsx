import type { FeedPerson } from "@tact/api"
import type { ReactNode } from "react"
import { useWindowDimensions, View } from "react-native"
import { type InCommon, tastesToShow } from "../profile/shared.ts"
import {
  badgeStickers,
  drinkingStickers,
  hereForStickers,
  tasteStickers,
} from "../profile/stickers.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Caption } from "../ui/Caption.tsx"
import { sizeToFit } from "../ui/captionFit.ts"
import { BESIDE, cellWidths, linesOf, WORDS } from "../ui/cellWidth.ts"
import { PaperHeart } from "../ui/icons.tsx"
import { Hills, Paper } from "../ui/Paper.tsx"
import { Sticker, type StickerName, signSticker } from "../ui/Sticker.tsx"
import { useSurface } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** For the diamond and the heart. */
const BUTTONS = 100

/** Without the bar below. On smaller ones the papers move closer together. */
const SMALL_PAGE = 620

/** Drawings that are so much smaller than they could be are hard to make out. */
const TINY = 0.6

/** Left and right of the papers, and of what is on them. */
const MARGINS = 2 * (18 + 12)

/** A drawing with words under it. `isShared` when both picked it. */
type Item = readonly [sticker: StickerName, words: string, isShared?: boolean]

/** How a group of items is laid out. The sizes are the ones it has when there is enough room. */
interface Rows {
  readonly items: ReadonlyArray<Item>
  readonly inRow: number
  readonly size: number
  /** Between the rows, and between those in a row. */
  readonly gap: number
}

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
  const { drinking, hereFor, languages } = details
  const isFull = badges.length > 0
  const facts = inRows(
    [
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
    ],
    isFull ? 48 : 68,
  )
  const tastes = tastesToShow(own, details).map(
    ({ taste, isShared }) =>
      [tasteStickers[taste], texts.attracts.tastes[taste], isShared] as const,
  )
  const said = inRows(
    badges.map((each) => [badgeStickers[each], texts.badges.names[each]] as const),
    50,
  )

  // All of it has to fit, because a finger that moves up goes on to the next person.
  const { fontScale } = useWindowDimensions()
  const inside = width - MARGINS
  const isSmall = height < SMALL_PAGE
  const gap = isSmall ? 8 : 14
  const hopeHeight = isSmall ? 38 : 52
  const papers = hopeHeight + 20 + gap + 32 + (tastes.length > 0 ? 42 : 0) + (isFull ? gap + 56 : 0)
  /** How much smaller than they could be the drawings are, so that these are there too. */
  const scaleWith = (liked: Rows) => {
    const rows = [facts, liked, said].flatMap((group) =>
      rowsOf(group).map((row) => ({
        size: group.size,
        rest:
          2 * PADDING +
          WORDS_ABOVE +
          group.gap +
          LINE * fontScale * linesIn(row, group, inside, fontScale),
      })),
    )
    const room = height - top - BUTTONS - papers - rows.reduce((sum, { rest }) => sum + rest, 0)
    const wanted = rows.reduce((sum, { size }) => sum + size, 0)
    return Math.min(1, room / Math.max(1, wanted))
  }
  const all: Rows =
    tastes.length > 4
      ? { items: tastes, inRow: 3, size: isFull ? 60 : 84, gap: 8 }
      : { items: tastes, inRow: 2, size: isFull ? 72 : 96, gap: 12 }
  // Nobody can tell what a tiny drawing shows. Then only the first ones are there.
  const liked =
    scaleWith(all) < TINY ? { items: tastes.slice(0, 3), inRow: 3, size: 60, gap: 8 } : all
  const scale = Math.max(0.35, scaleWith(liked))
  const grid = { width: inside, scale }
  const hope = hereFor ? texts.feed.hereFor[hereFor] : String(age)
  return (
    <View style={{ flex: 1, backgroundColor: ground }}>
      <Hills />
      <View style={{ paddingTop: top, paddingHorizontal: 18, gap }}>
        <Paper
          surface="butter"
          seed={21}
          tilt={-1.2}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            paddingVertical: 10,
            paddingHorizontal: 14,
          }}
        >
          <Sticker name={hereFor ? hereForStickers[hereFor] : "bubbles"} height={hopeHeight} />
          <Text
            look="heading"
            accessibilityRole="header"
            style={{
              flexShrink: 1,
              fontSize: hopeSize(hope, inside - 16 - 1.2 * hopeHeight, fontScale),
            }}
          >
            {hope}
          </Text>
        </Paper>
        {facts.items.length + tastes.length > 0 && (
          <Paper surface="paper" seed={22} style={{ paddingVertical: 14, paddingHorizontal: 12 }}>
            <Grid {...facts} {...grid} />
            {tastes.length > 0 && (
              <>
                <Heading>{texts.feed.attracts}</Heading>
                <Grid {...liked} {...grid} />
              </>
            )}
          </Paper>
        )}
        {isFull && (
          <Paper
            surface="sky"
            seed={23}
            tilt={0.8}
            style={{ paddingTop: 6, paddingBottom: 10, paddingHorizontal: 12 }}
          >
            <Heading>{texts.feed.said}</Heading>
            <Grid {...said} {...grid} />
          </Paper>
        )}
      </View>
    </View>
  )
}

/** Letters of the title font take at most this much of the room that those of captions do. */
const NARROWER = 0.85

/** It stays in one line, so long ones are smaller. */
const hopeSize = (words: string, room: number, fontScale: number) =>
  Math.max(16, sizeToFit(words, room / NARROWER, 24, 1, fontScale))

const Heading = ({ children }: { children: ReactNode }) => (
  <Text
    look="heading"
    accessibilityRole="header"
    style={{ marginTop: 6, marginBottom: 8, textAlign: "center" }}
  >
    {children}
  </Text>
)

/** Four stand in one row rather than one alone in a second. */
const inRows = (items: ReadonlyArray<Item>, size: number): Rows => ({
  items,
  inRow: items.length === 4 ? 4 : 3,
  size,
  gap: 0,
})

const rowsOf = ({ items, inRow }: Rows) =>
  Array.from({ length: Math.ceil(items.length / inRow) }, (_, at) =>
    items.slice(at * inRow, (at + 1) * inRow),
  )

const wordsOf = ([, words]: Item) => words

/** Above and below what stands in a cell, between the drawing and the words, and one line of them. */
const PADDING = 5
const WORDS_ABOVE = 4
const LINE = 18

/** The room next to the words. Those on a paper of their own don't touch its edge. */
const besideOf = (gap: number) => (gap === 0 ? BESIDE : gap / 2 + 5)

const linesIn = (
  row: ReadonlyArray<Item>,
  { inRow, gap }: Rows,
  width: number,
  fontScale: number,
) => {
  const words = row.map(wordsOf)
  if (gap === 0) return linesOf(words, width, fontScale)
  // Papers of the same width look better than words in one line.
  const isLong = (each: string) => linesOf([each], width / inRow, fontScale, besideOf(gap)) > 1
  return words.some(isLong) ? 2 : 1
}

const Grid = ({ width, scale, ...group }: Rows & { width: number; scale: number }) => {
  const { fontScale } = useWindowDimensions()
  const { inRow, size, gap } = group
  const beside = besideOf(gap)
  return rowsOf(group).map((row, rowAt) => {
    const lines = linesIn(row, group, width, fontScale)
    const widths = cellWidths(row.map(wordsOf), width, inRow, lines, fontScale, beside)
    // All in a row have the same height, also when one of them has less room.
    const drawing = Math.min(size * scale, ((Math.min(...widths) - gap) * 72) / 84)
    return (
      <View key={row[0]?.[1]} style={{ flexDirection: "row", justifyContent: "center" }}>
        {row.map(([sticker, words, isShared = false], at) => {
          const cell = widths[at] ?? 0
          return (
            <View key={words} style={{ width: cell, padding: gap / 2 }}>
              <Cell
                words={words}
                isShared={isShared}
                at={rowAt * inRow + at}
                heart={inRow > 2 ? 28 : 34}
              >
                <Sticker name={sticker} height={drawing} />
                <Caption room={cell - 2 * beside} size={WORDS} lines={lines}>
                  {words}
                </Caption>
              </Cell>
            </View>
          )
        })}
      </View>
    )
  })
}

/** In degrees. Papers that all lean the same way look printed. */
const TILTS = [-2, 1.6, 1.2, -1.4, 1.8, -1.2]

const inCell = {
  flexGrow: 1,
  alignItems: "center",
  gap: WORDS_ABOVE,
  paddingVertical: PADDING,
} as const

/** What both picked lies on a paper of its own, with a heart on the corner. */
function Cell({
  words,
  isShared,
  at,
  heart,
  children,
}: {
  words: string
  isShared: boolean
  at: number
  heart: number
  children: ReactNode
}) {
  const { feed } = useTexts()
  if (!isShared) return <View style={inCell}>{children}</View>
  return (
    <View accessible role="img" accessibilityLabel={feed.alsoYours(words)} style={{ flexGrow: 1 }}>
      <Paper
        surface="butter"
        seed={31 + at}
        tilt={TILTS[at % TILTS.length] ?? 0}
        edge={colors.white}
        style={inCell}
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
