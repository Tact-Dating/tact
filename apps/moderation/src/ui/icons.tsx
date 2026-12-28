const drawings = {
  back: "M15 5 8 12l7 7",
  go: "M9 5l7 7-7 7",
  todo: "M4 6h16v9h-5l-1 3h-4l-1-3H4z",
  find: "M17.500 11a6.500 6.500 0 1 1-13 0 6.500 6.500 0 0 1 13 0zM16 16l4.500 4.500",
  done: "M5 12.500l4.500 4.500L19 7",
  person:
    "M15.600 8a3.600 3.600 0 1 1-7.200 0 3.600 3.600 0 0 1 7.200 0zM4.500 20c1-4.200 3.800-6 7.500-6s6.500 1.800 7.500 6",
  eye: "M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM14.800 12a2.800 2.800 0 1 1-5.600 0 2.800 2.800 0 0 1 5.600 0z",
  blur: "M3 3l18 18M9.500 6c.8-.3 1.600-.5 2.500-.5 6 0 9.500 6.500 9.500 6.500a17 17 0 0 1-2.500 3.300M6 7.800A16 16 0 0 0 2.500 12S6 18.500 12 18.500c1.500 0 2.900-.4 4.100-1",
  cross: "M6 6l12 12M18 6L6 18",
  play: "M8 5.500v13l10.500-6.500z",
  lock: "M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3",
  undo: "M8 6 4 10l4 4M4 10h10a5 5 0 0 1 0 10h-3",
  mail: "M3.500 6h17v12h-17zM4 6.500l8 6.500 8-6.500",
  clock: "M20.500 12a8.500 8.500 0 1 1-17 0 8.500 8.500 0 0 1 17 0zM12 7.500V12l3 2",
} as const
export type IconName = keyof typeof drawings

/** Always next to words, or inside something that has a name. */
export const Icon = ({ name, size = 24 }: { name: IconName; size?: number }) => (
  <svg
    aria-hidden="true"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className="shrink-0"
  >
    <path d={drawings[name]} />
  </svg>
)
