import { longestOf } from "./captionFit.ts"

/** The font size of the words under drawings that stand in rows. */
export const WORDS = 14

/** The least room on both sides of the words. */
export const BESIDE = 2

/** One line if all words of the row fit into it as they are. */
export const linesOf = (
  row: ReadonlyArray<string>,
  width: number,
  fontScale = 1,
  beside = BESIDE,
) => {
  const needed = row.map((words) => longestOf(words, 1) * WORDS * fontScale + 1 + 2 * beside)
  return needed.reduce((sum, each) => sum + Math.ceil(each), 0) <= width ? 1 : 2
}

/**
 * How wide each of a row is. They stand in columns, like in a full row, unless a word needs
 * more. Then it gets what the others and the empty places can spare.
 */
export const cellWidths = (
  row: ReadonlyArray<string>,
  width: number,
  inFull: number,
  lines: number,
  fontScale = 1,
  beside = BESIDE,
): ReadonlyArray<number> => {
  const column = Math.floor(width / inFull)
  const needed = row.map(
    (words) => Math.ceil(longestOf(words, lines) * WORDS * fontScale) + 1 + 2 * beside,
  )
  if (needed.every((each) => each <= column)) return row.map(() => column)
  const all = needed.reduce((sum, each) => sum + each, 0)
  return needed.map((each) =>
    Math.floor(all > width ? (width * each) / all : each + (width - all) / row.length),
  )
}
