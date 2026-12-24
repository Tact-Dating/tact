import type { Look } from "@tact/api"

/** Every screen is dark. What a color stands for is part of the design, so use it only for that. */
export const colors = {
  /** Behind everything. */
  ground: "#121214",
  /** Behind a sheet that lies over a screen. */
  sheet: "#19181A",

  text: "#FFF8EE",
  /** Longer texts under a title. */
  soft: "#D6CFC8",
  /** Explanations, and second lines in lists. */
  quiet: "#B5B0AB",
  faint: "#8F8A86",

  /** The one main action on a screen. */
  white: "#FFFFFF",
  onWhite: "#141416",
  /** A main button that can't be pressed yet. */
  off: "#3A393C",
  onOff: "#CFC9C3",

  /** What someone picked, and what they said. */
  burgundy: "#6E1A2D",
  burgundyLine: "#B5596B",
  /** Large areas, and people without a photo. */
  deepBurgundy: "#5E1826",
  /** Things done well, badges and diamonds. */
  gold: "#E3B77E",
  /** Something needs the person, went wrong or can't be undone. */
  rose: "#E58A9C",

  /** Behind a note that something about the profile needs the person. */
  notice: "#33191F",
  /** Around the own photo. */
  ring: "#F3D9D2",
  /** Behind a message that lies on a photo. */
  invitation: "#221A1C",
  /** Behind an answer that both people gave, and the lines on it. */
  shared: "#FFF8EE",
  onShared: "#5E1826",
  onSharedGold: "#A5452F",
  /** The part of a slider that is used. */
  slider: "#C24A66",

  /** What can still be picked or filled in. */
  field: "#1D1D20",
  fieldLine: "#77716E",
  choiceLine: "#3C3C41",
  /** What others said, and where people write. */
  bubble: "#29282B",
  hairline: "#2C2C30",
  /** An outlined button. A photo behind it shows through a little. */
  outlined: "rgba(38,36,37,0.72)",
  shade: "rgba(5,5,6,0.72)",
  /** Where words will stand on a photo or a large area of color. */
  barOnPhoto: "rgba(255,248,238,0.13)",
  /** Behind a few words that stand on a photo. */
  label: "rgba(28,24,24,0.86)",
} as const

/** Only while the screen lights up a face for the camera. */
export const litColors = { ground: "#FFFFFF", text: colors.onWhite } as const

/** The colors people can choose for their own words. Used nowhere else. */
export const lookColors: Record<Look, string> = {
  burgundy: "#6E1A2D",
  plum: "#4B2A5C",
  night: "#1F3A5C",
  forest: "#22493A",
  amber: "#7A4A1C",
  smoke: "#4A474A",
}

/** Both have Polish and Cyrillic letters. */
export const fonts = {
  title: "Spectral_400Regular",
  text: "Onest_400Regular",
  medium: "Onest_500Medium",
  strong: "Onest_600SemiBold",
} as const
