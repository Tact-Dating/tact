import type { ProfileDetails } from "@tact/api"
import type { Texts } from "../texts/languages.ts"

/** What two people can have in common. */
export type InCommon = Pick<ProfileDetails, "hereFor" | "tastes">

export const nothing: InCommon = { hereFor: null, tastes: [] }

/** What both hope for, and the first thing that attracts both. Each is null when there is none. */
export const inCommon = (own: InCommon, theirs: InCommon) => ({
  hope: own.hereFor === theirs.hereFor ? own.hereFor : null,
  taste: theirs.tastes.find((taste) => own.tastes.includes(taste)) ?? null,
})

/** Both in one line, like "You both hope for long term, and you both like good talks." */
export const inCommonText = (own: InCommon, theirs: InCommon, { feed, match }: Texts) => {
  const { hope, taste } = inCommon(own, theirs)
  if (hope === null) return taste && feed.both[taste]
  return taste === null
    ? feed.bothHereFor[hope]
    : match.both(feed.bothHereFor[hope], feed.both[taste])
}
