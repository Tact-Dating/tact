import type { UserId } from "@tact/api"

/** After so many people without a like, the app suggests a rest. */
export const REST_AFTER = 20

/** Someone who was away for so long has rested already. In milliseconds. */
const RESTED = 30 * 60_000

/** Whom someone went past since their last like or rest, and when they did it last. */
export interface SkipsInRow {
  readonly ids: ReadonlySet<UserId>
  readonly at: number
}

export const noSkips: SkipsInRow = { ids: new Set(), at: 0 }

/** Going past the same person again doesn't count. */
export const addSkips = (
  { ids, at }: SkipsInRow,
  skipped: ReadonlyArray<UserId>,
  now: number,
): SkipsInRow =>
  skipped.length === 0
    ? { ids, at }
    : { ids: new Set([...(now - at < RESTED ? ids : []), ...skipped]), at: now }
