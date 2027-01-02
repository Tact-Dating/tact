import type { ScoreParts } from "@tact/api/moderation"
import { Duration } from "effect"

/** What people did longer ago doesn't count any more, so that everyone can recover. */
export const SCORE_LOOKS_BACK = Duration.days(30)

/** What takes points away is forgotten sooner. */
export const SCORE_FORGIVES_AFTER = Duration.days(14)

/** A chat counts as ignored when someone left the last message waiting for at least so long. */
export const IGNORED_AFTER = Duration.hours(6)

/**
 * The first version of the consent that says what decides the order. Without it nobody gets a
 * score, and what they hope for and what attracts them doesn't change who comes first.
 */
export const SCORE_SINCE_CONSENT = 3

/** For whoever has no score yet, or doesn't want one. */
export const MIDDLE_POINTS = 40

/** Points for the last visit, by how long ago that was. They are added when someone is picked. */
export const VISIT_POINTS = { today: 10, yesterday: 6, before: 3 } as const

/** How two people fit counts more than how someone behaves. Together 1. */
export const RANK = { fit: 0.6, score: 0.4 } as const

/** How well two people fit, 100 at most. */
export const FIT = {
  hereFor: 40,
  taste: { each: 8, most: 24 },
  /** The first one that is far enough. */
  distance: [
    { upTo: 3, points: 20 },
    { upTo: 10, points: 14 },
    { upTo: 25, points: 7 },
  ],
  /** When we don't know where one of the two is, so that nobody loses for not sharing it. */
  distanceUnknown: 10,
  /** Half of `hereFor` and `taste`, for whoever hasn't agreed that these change the order. */
  notAgreed: 32,
  language: 16,
} as const

/** So many of each ten come for this reason, at most. The best ones get the rest. */
export const PICKS = { likers: 3, random: 2 } as const

/**
 * What the database knows about someone, within `SCORE_LOOKS_BACK`, or `SCORE_FORGIVES_AFTER`
 * for what takes points away.
 */
export interface ScoreFacts {
  readonly answered: number
  readonly ignored: number
  readonly came: number
  readonly missed: boolean
  /** How many badges they have, however old. */
  readonly badges: number
  readonly photos: number
  readonly hasVideo: boolean
  readonly hasLine: boolean
  readonly hasPicks: boolean
  /** Reports that a moderator found right. */
  readonly reports: number
  /** How many different people blocked them. */
  readonly blockers: number
  /** How many people they liked, and how many they went past. */
  readonly liked: number
  readonly skipped: number
  /** People who liked them and have no answer yet. */
  readonly waiting: number
}

const step = (count: number, points: ReadonlyArray<number>) =>
  points[Math.min(count, points.length - 1)] ?? 0

/** The points of a score, and what they are made of. Up to 90, without those for the last visit. */
export const scoreOf = (facts: ScoreFacts) => {
  const { answered, ignored, liked, skipped } = facts
  const parts: ScoreParts = {
    // Five average chats on top, so that a single bad one changes little.
    answers: Math.round(((answered + 2.5) / (answered + ignored + 5)) * 40),
    dates: facts.missed ? 0 : step(facts.came, [5, 10, 15]),
    badges: step(facts.badges, [0, 8, 15]),
    photos: step(facts.photos, [0, 2, 5, 8]),
    video: facts.hasVideo ? 6 : 0,
    line: facts.hasLine ? 3 : 0,
    picks: facts.hasPicks ? 3 : 0,
    reports: facts.reports === 0 ? 0 : -20 * facts.reports,
    blocks: facts.blockers >= 3 ? -10 : 0,
    // Whoever likes everyone says nothing about whom they like.
    likes: liked + skipped >= 50 && liked > 0.8 * (liked + skipped) ? -10 : 0,
  }
  return {
    parts,
    points: Object.values(parts).reduce((sum, part) => sum + part, 0),
    // Or a few people get all the likes and can't answer them.
    waiting: Math.min(30, Math.max(0, facts.waiting - 10)),
  }
}
