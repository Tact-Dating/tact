/** Most checks take a few seconds. If a person has to look, it can take hours. */
const SOON = 3_000
const LATER = 15_000
const SOON_FOR = 60_000

/** How long to wait until asking again if a photo is decided, in milliseconds. */
export const nextLook = (waitedFor: number) => (waitedFor < SOON_FOR ? SOON : LATER)
