import { Duration, Effect, Schema, Struct } from "effect"
import { WantsToMeet } from "./account.ts"
import { Badge } from "./badges.ts"
import { ChatSummary } from "./chat.ts"
import { UserId } from "./ids.ts"
import { onlyKnown } from "./known.ts"
import { Photo } from "./photo.ts"
import { ProfileDetails } from "./profile.ts"
import { Sign } from "./sign.ts"
import { Square } from "./square.ts"
import { Video } from "./video.ts"

/** So many people come at once. */
export const FEED_STEP = 10

/** More come when only so many are left that someone has not gone past. */
export const FEED_LOW = 5

/** The app asks for more when so many follow the person in front. Less than `FEED_LOW`. */
export const ASK_AT = 3

/** So many of those someone went past are still there to go back to. */
export const FEED_BEHIND = 10

/**
 * So many people someone gets in 24 hours. Then the feed stops until the first ones are a day old.
 * Whoever was sent counts, also when they don't fit any more. So other filters never bring more
 * people. Afterwards they only choose among these.
 */
export const MOST_A_DAY = 40

/** Someone who has not been here for longer is not shown to others. */
export const ACTIVE_FOR = Duration.days(3)

/** Someone counts as online for so long after doing something. */
export const ONLINE_FOR = Duration.minutes(10)

/** A like is forgotten after this, unless it became a match. */
export const LIKES_STAY = Duration.days(30)

/**
 * So long two people don't see each other after their chat has ended. Then both can like the other
 * again. It is longer after a goodbye, a block or anything else than when the time just ran out.
 */
export const RESTS_FOR = { ranOut: Duration.days(1), left: Duration.days(7) } as const

/** So long someone who was skipped comes after everyone else. Then it is forgotten. */
export const SKIPS_STAY = Duration.days(30)

/** Someone counts as a new joiner for so long after finishing their profile. */
export const NEW_FOR = Duration.days(7)

/** So many new joiners, whom someone has not seen, open each `FEED_STEP`. */
export const NEW_ON_TOP = 3

/** Someone in the feed, or behind a chat. Their name is not here: only a chat shows it. */
export const FeedPerson = Schema.Struct({
  id: UserId,
  age: Schema.Int,
  /** Nothing says how long someone has been away. */
  online: Schema.Boolean,
  /** Whole kilometers. Null when we don't know where one of the two is. */
  distance: Schema.NullOr(Schema.Int),
  details: ProfileDetails.mapFields(Struct.omit(["wantsToMeet", "showsSign", "hiddenBadges"])),
  /** Null unless they chose to show it. */
  sign: Schema.NullOr(Sign),
  /** At most MAX_BADGES, and none that they hide. */
  badges: onlyKnown(Badge),
  photos: Schema.Array(Photo),
  video: Schema.NullOr(Video),
  /** They have photos, but show them and the video only after a match. */
  hidesPhotos: Schema.Boolean,
  /** So many of the photos show the face from the face check. 0 can also mean "not compared". */
  matchingPhotos: Schema.Int.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  /** False after they said goodbye or left a note without an answer. Then it takes two hearts. */
  takesNotes: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(true))),
})
export type FeedPerson = typeof FeedPerson.Type

/** The highest one means "and older". */
export const FILTER_AGE = { min: 18, max: 60 } as const

const FilterAge = Schema.Int.check(
  Schema.isBetween({ minimum: FILTER_AGE.min, maximum: FILTER_AGE.max }),
)

/** In kilometers. The highest one means "any distance". */
export const FILTER_DISTANCE = { min: 1, max: 50 } as const

/** Who someone wants in their feed. */
export const Filters = Schema.Struct({
  minAge: FilterAge,
  maxAge: FilterAge,
  /** Does nothing for someone who does not share their location. */
  maxDistance: Schema.Int.check(
    Schema.isBetween({ minimum: FILTER_DISTANCE.min, maximum: FILTER_DISTANCE.max }),
  ),
  wantsToMeet: WantsToMeet,
}).check(Schema.makeFilter(({ minAge, maxAge }) => minAge <= maxAge || "Wrong order"))
export type Filters = typeof Filters.Type

export const Feed = Schema.Struct({
  people: Schema.Array(FeedPerson),
  /** Those among them whom someone went past already. The app opens with the first of the others, if any. */
  gonePast: Schema.Array(UserId).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  /** When others come, for someone who saw enough for a day. Null while nobody is held back. */
  moreAt: Schema.NullOr(Schema.Int).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  filters: Filters,
  /** We know roughly where the person asking is. */
  hasLocation: Schema.Boolean,
  /** Where that is, so that the app only sends another one. */
  square: Schema.NullOr(Square).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
})
export type Feed = typeof Feed.Type

export const SeenBy = Schema.Literals([
  "everyone",
  /** Others see the profile, and the photos only after a match. */
  "withoutPhotos",
  /** No new people. Chats stay, and they can look around but not like. */
  "nobody",
])
export type SeenBy = typeof SeenBy.Type

/** Someone who is hidden can't like others: those would not know who it is. */
export class LikeRefused extends Schema.TaggedError<LikeRefused>()("LikeRefused", {
  reason: Schema.Literals(["hidden", "noPhoto"]),
}) {}

/** The new chat when the other person had liked them too. Otherwise nothing is said. */
export const Liked = Schema.Struct({ match: Schema.NullOr(ChatSummary) })
export type Liked = typeof Liked.Type
