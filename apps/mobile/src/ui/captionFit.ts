/**
 * How wide the letters of our captions are, in hundredths of the font size. Made from
 * Inter SemiBold, for all letters of our six languages.
 */
const LETTERS: Readonly<Record<number, string>> = {
  25: "  ",
  26: "ijlìíîïĩīĭįıĵĺļłіїј",
  28: "IÌÍÎÏĨĪĬĮİІЇ",
  29: "’",
  32: "!,.:¡¦·¹",
  33: "';¸ſ",
  35: "`t´ţŧ",
  36: "|",
  37: "()[]",
  38: "/\\ľ",
  39: "f",
  40: "rŕŗř",
  42: "1ŀť",
  45: "{}¯²гѓґ",
  46: "ª°³",
  47: "-_",
  48: "^„",
  49: "º",
  50: "т”–•",
  51: "з“",
  52: '"ĳ',
  54: "*?¿",
  55: "sśŝşšѕ",
  56: "¥",
  57: "Lakxz§àáâãäåāăąķĸĹĻĽĿźżžавкхяќ",
  58: "7Jc¢çćĉċčĴЃЈГсьэєҐ",
  59: "Fevyèéêëðýÿēĕėęěŷелучѐёў",
  60: "¶Łбпџ",
  61: "5Ehnou¨µÈÉÊËñòóôõöøùúûüĒĔĖĘĚĥħńņňŋōŏőũūŭůűųЀЁЕийнођћѝ",
  62: "2bdpqþđр",
  63: "g£«»ĝğġģ",
  64: "#3689ßЗц",
  65: "$PRSZŔŖŘŚŜŞŠŹŻŽЅБРЯд",
  66: "&0BT®ÞŢŤŦВТЬ",
  67: "+4<=>~¬±×÷ЎУъ",
  70: "KĶЌК",
  71: "YÝŶŸЧ",
  72: "DXĎХ",
  73: "AVÀÁÂÃÄÅĀĂĄЏА",
  74: "CUÇÙÚÛÜĆĈĊČďŨŪŬŮŰŲЄСЭ",
  75: "GH¤ÐĐĜĞĠĢĤЛНПЦф",
  76: "NÑŃŅŇŊЍИЙ",
  77: "OQÒÓÔÕÖØŌŎŐО",
  78: "ы",
  80: "Ħм",
  83: "¼ФЪ",
  84: "wŵ",
  85: "ЂДжш",
  86: "Ĳю",
  87: "½щ",
  89: "Ћ",
  90: "m",
  91: "©¾æЫ",
  92: "MМњ",
  94: "љ",
  96: "…",
  98: "Ш",
  99: "œ",
  100: "%@Щ",
  101: "ÆŒ",
  102: "WŴ",
  103: "ЖЮ",
  112: "Љ",
  113: "Њ",
}

const widths = new Map(
  Object.entries(LETTERS).flatMap(([width, letters]) =>
    [...letters].map((letter) => [letter, Number(width) / 100] as const),
  ),
)

/** Phones round, and move some letters apart. */
const SPARE = 1.03
/** For a letter that isn't in the font. Few are wider. */
const UNKNOWN = 0.955

/** How much room words take next to each other, for each point of the font size. */
export const widthOf = (words: string) =>
  SPARE * [...words].reduce((sum, letter) => sum + (widths.get(letter) ?? UNKNOWN), 0)

/** The same for the longest line, when the words are spread over this many. */
export const longestOf = (words: string, lines: number): number => {
  if (lines === 1) return widthOf(words)
  const ends = [...words.matchAll(/[ -]/g)].map(({ index }) => index)
  return Math.min(
    widthOf(words),
    ...ends.map((end) =>
      Math.max(widthOf(words.slice(0, end + 1)), longestOf(words.slice(end + 1), lines - 1)),
    ),
  )
}

/**
 * The largest font size, up to `size`, at which no word has to break. Phones break a word
 * that is too long wherever the line ends.
 */
export const sizeToFit = (words: string, room: number, size: number, lines = 2, fontScale = 1) =>
  Math.min(size, Math.floor((10 * room) / (longestOf(words, lines) * fontScale)) / 10)
