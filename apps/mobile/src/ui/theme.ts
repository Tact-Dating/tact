import type { Look } from "@tact/api"

/**
 * The colors of the paper. A screen, a sheet or a note is made of one of them, and says so
 * with `On` from `surface.tsx`. What stands on it asks for "text" or "soft" and gets what
 * can be read there, so use the names here only for things that look the same everywhere.
 */
export const colors = {
  pine: "#1C4A45",
  butter: "#F5D27B",
  brick: "#7E3531",
  night: "#2C3F66",
  peach: "#E9A27E",
  /** Sheets, the bar at the bottom, cards. */
  paper: "#FBF6EA",
  mint: "#E3ECE8",
  /** Stands out from what is written on mint. */
  sage: "#BFDCD0",
  coral: "#FF9B82",
  sky: "#A9E4FF",
  white: "#FFFFFF",
  /** Text on everything that is light. */
  ink: "#17302F",
  /** The lines of the stickers. */
  outline: "#12131C",

  /** Can't be undone, or went wrong, on light paper. */
  danger: "#A9382A",
  /** The dot at a chat with something new. */
  news: "#B5341F",
  /** The strip that a sheet is pulled by. */
  handle: "#C9BFA8",
  /** Over what lies behind a sheet. */
  shade: "rgba(9,28,25,0.62)",
  /** Behind a button or a few words that stand on a picture. */
  label: "rgba(23,48,47,0.72)",
  /** The part of a ring or a line that is still to come, on a picture. */
  toCome: "#4E7B74",
} as const

interface Surface {
  /** Decides how the clock and the battery at the top of the phone look. */
  readonly dark: boolean
  readonly ground: string
  readonly text: string
  /** Longer texts under a title, explanations, and second lines in lists. */
  readonly soft: string
  readonly line: string
  readonly danger: string
  /** The one main action on a screen, and what someone picked. */
  readonly main: string
  readonly onMain: string
  /** Another way forward. */
  readonly second: string
  readonly onSecond: string
  /** A main button that waits or can't be pressed yet. */
  readonly off: string
  readonly onOff: string
  /** Something to pick, and the line around it. */
  readonly choice: string
  readonly choiceLine: string
  /** A large thing to pick, with a picture in it, and the place of what is still loading. */
  readonly tile: string
  /** Where something is written that isn't on a note. */
  readonly field: string
  readonly onField: string
  /** The two hills at the bottom of a screen. */
  readonly hills: readonly [far: string, near: string] | null
}

const dark = (ground: string, tile: string, hills: Surface["hills"]): Surface => ({
  dark: true,
  ground,
  text: colors.white,
  soft: "rgba(255,255,255,0.82)",
  line: "rgba(255,255,255,0.18)",
  danger: "#FFC4AE",
  main: colors.butter,
  onMain: colors.ink,
  second: colors.paper,
  onSecond: colors.ink,
  off: "rgba(255,255,255,0.14)",
  onOff: colors.white,
  choice: "transparent",
  choiceLine: colors.butter,
  tile,
  field: colors.white,
  onField: colors.ink,
  hills,
})

const light = (ground: string, soft: string, tile: string): Surface => ({
  dark: false,
  ground,
  text: colors.ink,
  soft,
  line: "rgba(23,48,47,0.16)",
  danger: colors.danger,
  main: colors.pine,
  onMain: colors.white,
  second: tile,
  onSecond: colors.ink,
  off: "rgba(23,48,47,0.12)",
  onOff: colors.ink,
  choice: tile,
  choiceLine: tile,
  tile,
  field: colors.white,
  onField: colors.ink,
  hills: null,
})

const SOFT = "#4C6361"

export const surfaces = {
  pine: dark(colors.pine, "#2A5F58", ["#1A443F", "#143A36"]),
  /** Under the lantern, where the hill fills the rest of the screen. */
  hill: dark("#143A36", "#2A5F58", null),
  brick: dark(colors.brick, "#93504A", ["#74302C", "#6A2B28"]),
  night: dark(colors.night, "#43557C", ["#28395D", "#223253"]),
  plum: dark("#5A3350", "#704A67", ["#532E4A", "#4A2842"]),
  /** Far enough from pine to be a color of its own in front of it. */
  forest: dark("#3F6638", "#5A7F53", ["#395D33", "#32532D"]),
  amber: dark("#80501F", "#97693B", ["#774A1C", "#6B4218"]),
  smoke: dark("#4A4F55", "#62676D", ["#44494F", "#3D4247"]),

  white: light(colors.white, SOFT, colors.mint),
  paper: light(colors.paper, SOFT, colors.mint),
  mint: light(colors.mint, SOFT, colors.white),
  sage: light(colors.sage, SOFT, colors.white),
  butter: light(colors.butter, "#3E4A38", colors.paper),
  sky: light(colors.sky, "#2F4F55", colors.paper),
  peach: light(colors.peach, "#3E3A35", colors.paper),
} as const satisfies Record<string, Surface>

export type SurfaceName = keyof typeof surfaces
export type { Surface }

/** Only while the screen lights up a face for the camera. */
export const litColors = { ground: "#FFFFFF", text: colors.ink } as const

/** The paper that people can choose for their own words. */
export const lookSurfaces = {
  burgundy: "brick",
  plum: "plum",
  night: "night",
  forest: "forest",
  amber: "amber",
  smoke: "smoke",
} as const satisfies Record<Look, SurfaceName>

export const fonts = {
  title: "TactTitle",
  /** The letters of the other one are only Latin. */
  titleCyrillic: "TactTitleCyrillic",
  text: "Inter_400Regular",
  strong: "Inter_600SemiBold",
} as const

const CYRILLIC = /[\u0400-\u04ff]/

/** The font of titles for these words, which can be someone's own in another language. */
export const titleFont = (words: string, cyrillic = false) =>
  cyrillic || CYRILLIC.test(words) ? fonts.titleCyrillic : fonts.title
