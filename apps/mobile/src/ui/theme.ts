export const colors = {
  ink: "#12131C",
  soft: "#55586E",
  line: "#7A7D90",
  hairline: "#DAD6CB",
  sand: "#EFEDE6",
  white: "#FFFFFF",
  sun: "#F6D860",
  coral: "#FF9B82",
  lilac: "#C3B4FF",
  sky: "#A9E4FF",
  /** Problems, and what can't be undone. On light backgrounds only. */
  danger: "#A3202C",
  /** Background of a main button that can't be pressed yet. */
  off: "#8A8C9C",
} as const

/** For the dark screens of sign-up. */
export const night = {
  text: "#F2F1F6",
  soft: "#D3D4DE",
  quiet: "#B4B6C6",
  field: "#20222F",
  line: "#8A8C9C",
  tileLine: "#55586E",
} as const

/** What a screen needs that exists in a dark and a light version. */
export const looks = {
  dark: {
    background: colors.ink,
    text: night.text,
    soft: night.soft,
    field: night.field,
    line: night.line,
  },
  light: {
    background: colors.white,
    text: colors.ink,
    soft: colors.soft,
    field: colors.white,
    line: colors.line,
  },
} as const

export type Look = keyof typeof looks

export const fonts = {
  title: "Newsreader_400Regular",
  /** Newsreader has no Cyrillic letters. */
  cyrillicTitle: "Spectral_400Regular",
  text: "Inter_400Regular",
  strong: "Inter_600SemiBold",
} as const
