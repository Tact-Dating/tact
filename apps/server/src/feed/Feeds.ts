import {
  ACTIVE_FOR,
  ageOn,
  FEED_BEHIND,
  FEED_LOW,
  FEED_STEP,
  type Feed,
  type FeedPerson,
  FILTER_DISTANCE,
  type Filters,
  kilometersBetween,
  LIKES_STAY,
  MAX_BADGES,
  MOST_A_DAY,
  NEW_FOR,
  NEW_ON_TOP,
  ONLINE_FOR,
  SeenBy,
  SKIPS_STAY,
  type Square,
  signOf,
  squareSize,
  UserId,
  WantsToMeet,
} from "@tact/api"
import { RankedPerson } from "@tact/api/moderation"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { dayInCountry } from "../country.ts"
import { Badges } from "../profiles/Badges.ts"
import { PhotoMatches } from "../profiles/PhotoMatches.ts"
import { Photos } from "../profiles/Photos.ts"
import { DetailsRow, detailsOf } from "../profiles/Profiles.ts"
import { type More, runAll } from "../runAll.ts"
import { bornBetween } from "./bornBetween.ts"
import { onlyByLikes } from "./onlyByLikes.ts"
import { Scores } from "./Scores.ts"
import { FIT, MIDDLE_POINTS, PICKS, RANK, VISIT_POINTS } from "./score.ts"

const DAY = Duration.toMillis(Duration.days(1))

/** Where someone is, in a row of `profiles`. */
const Place = {
  square_north: Schema.NullOr(Schema.Int),
  square_east: Schema.NullOr(Schema.Int),
}
const squareIn = (row: {
  readonly square_north: number | null
  readonly square_east: number | null
}): Square | null =>
  row.square_north === null || row.square_east === null
    ? null
    : { north: row.square_north, east: row.square_east }

const Viewer = Schema.Struct({
  ...Place,
  max_distance: Schema.Int,
  sex: Schema.String,
  wants_to_meet: Schema.fromJsonString(WantsToMeet),
  min_age: Schema.Int,
  max_age: Schema.Int,
  seen_by: SeenBy,
  demo: Schema.Int,
  here_for: Schema.NullOr(Schema.String),
  agreed_to_score: Schema.BooleanFromBit,
  /** JSON lists, which only the database looks into. */
  tastes: Schema.String,
  languages: Schema.String,
})
const decodeViewers = Schema.decodeUnknownEffect(Schema.Array(Viewer))

const PersonRow = Schema.Struct({
  ...DetailsRow.fields,
  ...Place,
  user_id: UserId,
  seen_by: SeenBy,
  /** Null for someone who has not opened the feed yet. */
  last_active_at: Schema.NullOr(Schema.Int),
  /** Only asked for the feed. Elsewhere nobody can send a note. */
  only_by_likes: Schema.optionalKey(Schema.BooleanFromBit),
  /** Only asked for the feed: this person went past them today. */
  is_past: Schema.optionalKey(Schema.BooleanFromBit),
})
const decodePeople = Schema.decodeUnknownEffect(Schema.Array(PersonRow))
const decodeRanked = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ ...RankedPerson.fields, wasSkipped: Schema.BooleanFromBit })),
)
const decodeIds = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ user_id: UserId })))
const decodeCount = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      sent: Schema.Int,
      ahead: Schema.Int,
      first: Schema.NullOr(Schema.Int),
    }),
  ),
)

/** Who sees whom. */
export class Feeds extends Context.Service<
  Feeds,
  {
    /** Those who come next, and the last ones they went past. Adds others when few are left. */
    readonly open: (id: UserId) => Effect.Effect<Feed>
    /**
     * Someone behind an open chat, whether or not they would fit into the feed. Null
     * while they are hidden from everyone.
     */
    readonly person: (
      id: UserId,
      other: UserId,
      /** Nobody has answered the note that opened the chat, which is not a match yet. */
      chat: { readonly unanswered: boolean },
    ) => Effect.Effect<FeedPerson | null>
    /** Those among them who may be shown now, in this order, whatever the filters say. */
    readonly among: (
      id: UserId,
      others: ReadonlyArray<UserId>,
    ) => Effect.Effect<ReadonlyArray<FeedPerson>>
    /** They saw these and went on without a like. */
    readonly skip: (id: UserId, others: ReadonlyArray<UserId>) => Effect.Effect<void>
    readonly setFilters: (id: UserId, filters: Filters) => Effect.Effect<void>
    /** Keeps only the last place, or none. */
    readonly setSquare: (id: UserId, square: Square | null) => Effect.Effect<void>
    readonly seenBy: (id: UserId) => Effect.Effect<SeenBy>
    readonly setSeenBy: (id: UserId, seenBy: SeenBy) => Effect.Effect<void>
    /** Those among them who show their photos only after a match. */
    readonly hidingPhotos: (ids: ReadonlyArray<UserId>) => Effect.Effect<ReadonlySet<UserId>>
    /**
     * Who would come next, and why, for the moderators' page of a test server. Only with scores.
     * It adds nobody.
     */
    readonly explain: (id: UserId) => Effect.Effect<ReadonlyArray<RankedPerson>>
    /** Notes that they are using the app. */
    readonly wasHere: (id: UserId) => Effect.Effect<void>
    readonly cleanUp: Effect.Effect<More>
  }
>()("@tact/server/Feeds") {
  static readonly layer = Layer.effect(
    Feeds,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const photos = yield* Photos
      const badges = yield* Badges
      const matches = yield* PhotoMatches
      const scores = yield* Scores

      const wasHere = Effect.fn("Feeds.wasHere")(function* (id: UserId) {
        const now = yield* Clock.currentTimeMillis
        // Once a minute is exact enough, and saves most of the writing.
        yield* sql`
          UPDATE profiles SET last_active_at = ${now}
          WHERE user_id = ${id} AND COALESCE(last_active_at, 0) < ${now - 60_000}`.pipe(
          Effect.orDie,
        )
      })

      const viewerOf = (id: UserId) =>
        sql`
          SELECT sex, wants_to_meet, min_age, max_age, seen_by, demo,
            max_distance, square_north, square_east, here_for, tastes, languages,
            -- Store reviewers always find the people who like them first, so that they get a match.
            demo = 0 AND ${scores.agreed(sql`profiles.user_id`)} AS agreed_to_score
          FROM profiles WHERE user_id = ${id}`.pipe(
          Effect.flatMap(decodeViewers),
          Effect.flatMap(([viewer]) =>
            viewer === undefined
              ? Effect.die("A person without a profile")
              : Effect.succeed(viewer),
          ),
          Effect.orDie,
        )

      /** On a row of `profiles`: they agree, and passed the face check. */
      const isReady = sql`(EXISTS (SELECT 1 FROM consents WHERE consents.user_id = profiles.user_id
          AND about = 'matching' AND withdrawn_at IS NULL)
        AND EXISTS (SELECT 1 FROM face_checks WHERE face_checks.user_id = profiles.user_id
          AND passed_at IS NOT NULL AND asked_again_at IS NULL))`

      /** On a row of `profiles`: someone who can be shown to this person, and is still new. */
      const isThere = (id: UserId, viewer: typeof Viewer.Type) => sql`(
        profiles.user_id <> ${id}
        AND set_up_at IS NOT NULL AND sex IS NOT NULL AND closed_by IS NULL
        AND demo = ${viewer.demo}
        AND ${isReady}
        AND seen_by <> 'nobody'
        AND NOT EXISTS (SELECT 1 FROM blocks
          WHERE (blocks.user_id = ${id} AND blocked_id = profiles.user_id)
            OR (blocks.user_id = profiles.user_id AND blocked_id = ${id}))
        AND EXISTS (SELECT 1 FROM photos WHERE photos.user_id = profiles.user_id AND kind = 'photo'
          AND state IN ('shown', 'blurred'))
        AND NOT EXISTS (SELECT 1 FROM matches
          WHERE (person_a = ${id} AND person_b = profiles.user_id)
            OR (person_b = ${id} AND person_a = profiles.user_id)))`

      /**
       * On a row of `profiles`: at most so many kilometers from here. The database can't be relied on
       * for more than plain sums. For so few kilometers it is enough to treat the earth as flat.
       */
      const isWithin = (here: Square, kilometers: number) => {
        const size = squareSize(here)
        const north = sql`((square_north - ${here.north}) * ${size.north})`
        const east = sql`((square_east - ${here.east}) * ${size.east})`
        return sql`${north} * ${north} + ${east} * ${east} < ${(kilometers + 0.5) ** 2}`
      }

      /** A number from the code, written out. A statement takes only 100 values at Cloudflare. */
      const fixed = (number: number) => sql.literal(String(number))

      /** On a row of `profiles`: how well they fit this person, up to 100. */
      const fitWith = (viewer: typeof Viewer.Type) => {
        const { hereFor, taste, distance, distanceUnknown, notAgreed, language } = FIT
        const here = squareIn(viewer)
        const steps = (here: Square) =>
          distance.map(
            ({ upTo, points }) => sql`WHEN ${isWithin(here, upTo)} THEN ${fixed(points)}`,
          )
        const near =
          here === null
            ? sql`${fixed(distanceUnknown)}`
            : sql`CASE WHEN square_north IS NULL OR square_east IS NULL THEN ${fixed(distanceUnknown)}
                ${sql.join(" ", false)(steps(here))} ELSE 0 END`
        return sql`(
          IIF(${scores.agreed(sql`profiles.user_id`)},
            IIF(here_for = ${viewer.here_for}, ${fixed(hereFor)}, 0)
              + MIN(${fixed(taste.most)}, ${fixed(taste.each)} * (
                SELECT COUNT(*) FROM json_each(profiles.tastes)
                WHERE value IN (SELECT value FROM json_each(${viewer.tastes})))),
            ${fixed(notAgreed)})
          + ${near}
          + IIF(EXISTS (SELECT 1 FROM json_each(profiles.languages)
            WHERE value IN (SELECT value FROM json_each(${viewer.languages}))), ${fixed(language)}, 0))`
      }

      /**
       * Everyone who could come next, with the reason and the order in which they are picked. New
       * joiners and those who like this person already are first, each only a few. A few others come
       * by chance, so that nobody disappears. The rest are the best ones, by how well the two fit
       * and by their score. Whoever was skipped comes after everyone else.
       */
      const ranked = (id: UserId, viewer: typeof Viewer.Type, now: number) => {
        const visit = sql`CASE WHEN last_active_at > ${now - DAY} THEN ${fixed(VISIT_POINTS.today)}
          WHEN last_active_at > ${now - 2 * DAY} THEN ${fixed(VISIT_POINTS.yesterday)}
          ELSE ${fixed(VISIT_POINTS.before)} END`
        return sql`
          SELECT *, ROW_NUMBER() OVER (
            ORDER BY was_skipped, why = 'best', IIF(was_skipped, skipped, 0), rank DESC, turn, person) AS pick
          FROM (
            SELECT *, CASE
              WHEN is_new AND nth_new <= ${fixed(NEW_ON_TOP)} THEN 'new'
              WHEN nth_liker <= ${fixed(PICKS.likers)} THEN 'likedThem'
              WHEN NOT was_skipped AND ROW_NUMBER() OVER (
                PARTITION BY was_skipped, is_new AND nth_new <= ${fixed(NEW_ON_TOP)},
                  COALESCE(nth_liker <= ${fixed(PICKS.likers)}, 0) ORDER BY turn) <= ${fixed(PICKS.random)} THEN 'random'
              ELSE 'best' END AS why
            FROM (
              SELECT *, IIF(likes_them AND NOT (is_new AND nth_new <= ${fixed(NEW_ON_TOP)}),
                ROW_NUMBER() OVER (
                  PARTITION BY likes_them, is_new AND nth_new <= ${fixed(NEW_ON_TOP)}
                  ORDER BY liked_at, person), NULL) AS nth_liker
              FROM (
                SELECT *, ROW_NUMBER() OVER (
                  PARTITION BY is_new ORDER BY likes_them DESC, rank DESC, turn) AS nth_new
                FROM (
                  SELECT *, ${fixed(RANK.fit)} * fit + ${fixed(RANK.score)} * score - waiting AS rank,
                    skipped > 0 AND NOT likes_them AS was_skipped
                  FROM (
                    SELECT profiles.user_id AS person, profiles.name AS name, liked_at,
                      liked_at IS NOT NULL AS likes_them,
                      COALESCE(earlier.skipped_at, 0) AS skipped,
                      COALESCE(earlier.added_at, 0) AS seen_at,
                      earlier.shown_id IS NULL
                        AND set_up_at > ${now - Duration.toMillis(NEW_FOR)} AS is_new,
                      ${fitWith(viewer)} AS fit,
                      MAX(0, COALESCE(points, ${fixed(MIDDLE_POINTS)}) + ${visit}) AS score,
                      COALESCE(waiting, 0) AS waiting,
                      RANDOM() AS turn
                    FROM profiles
                    LEFT JOIN feed AS earlier
                      ON earlier.user_id = ${id} AND earlier.shown_id = profiles.user_id
                    LEFT JOIN likes ON from_id = profiles.user_id AND to_id = ${id}
                      AND liked_at > COALESCE(earlier.skipped_at, 0)
                    LEFT JOIN scores ON scores.user_id = profiles.user_id
                    WHERE (${mayBeShown(id, viewer, now)})
                  ) WHERE seen_at <= ${now - DAY}
                )
              )
            )
          )`
      }

      /**
       * Everyone who may be shown to someone now, as a condition on `profiles`. It is
       * asked again each time, so nobody stays in a feed after hiding or leaving.
       */
      const mayBeShown = (id: UserId, viewer: typeof Viewer.Type, now: number) => {
        const born = bornBetween(dayInCountry(now), viewer.min_age, viewer.max_age)
        const here = squareIn(viewer)
        const near = () => {
          if (here === null || viewer.max_distance >= FILTER_DISTANCE.max) return sql``
          return sql`AND square_north IS NOT NULL AND square_east IS NOT NULL
            AND ${isWithin(here, viewer.max_distance)}`
        }
        return sql`
          ${isThere(id, viewer)}
          AND (last_active_at > ${now - Duration.toMillis(ACTIVE_FOR)} OR demo = 1)
          AND sex IN ${sql.in(viewer.wants_to_meet)}
          AND EXISTS (SELECT 1 FROM json_each(wants_to_meet) WHERE value = ${viewer.sex})
          AND birth_date <= ${born.latest}
          ${born.earliest === null ? sql`` : sql`AND birth_date > ${born.earliest}`}
          ${near()}
          AND NOT EXISTS (SELECT 1 FROM likes WHERE from_id = ${id} AND to_id = profiles.user_id)
          -- Who joined with someone's link meets them there or not at all, see Invites.
          AND NOT EXISTS (SELECT 1 FROM invited
            WHERE ((invited.user_id = ${id} AND inviter_id = profiles.user_id)
              OR (invited.user_id = profiles.user_id AND inviter_id = ${id}))
              AND (answer = 'hello' OR (was_here = 0 AND answer IS NOT 'dismissed')))`
      }

      /** What someone sees of others. */
      const look = Effect.fnUntraced(function* (
        viewer: typeof Viewer.Type,
        rows: ReadonlyArray<typeof PersonRow.Type>,
        now: number,
        showsPhotos = (each: typeof PersonRow.Type) => each.seen_by === "everyone",
      ) {
        // Whoever hides from new people doesn't tell old ones where they are.
        const showsWhere = (each: typeof PersonRow.Type) => each.seen_by !== "nobody"
        const visible = rows.filter((each) => showsPhotos(each))
        const theirIds = visible.map((each) => each.user_id)
        const theirPhotos = yield* photos.listForAll(theirIds)
        const theirVideos = yield* photos.videosForAll(theirIds)
        const theirMatches = yield* matches.countsOf(theirIds)
        const theirBadges = yield* badges.earnedBy(rows.map((each) => each.user_id))
        const here = squareIn(viewer)
        return rows.map((each): FeedPerson => {
          const { wantsToMeet: _, showsSign, hiddenBadges, ...details } = detailsOf(each)
          const there = squareIn(each)
          return {
            id: each.user_id,
            age: ageOn(dayInCountry(now), each.birth_date),
            online:
              showsWhere(each) && (each.last_active_at ?? 0) > now - Duration.toMillis(ONLINE_FOR),
            distance: here && there && showsWhere(each) ? kilometersBetween(here, there) : null,
            details,
            sign: showsSign ? signOf(each.birth_date) : null,
            badges: (theirBadges.get(each.user_id) ?? [])
              .filter((badge) => !hiddenBadges.includes(badge))
              .slice(0, MAX_BADGES),
            photos: theirPhotos.get(each.user_id) ?? [],
            video: theirVideos.get(each.user_id) ?? null,
            matchingPhotos: theirMatches.get(each.user_id) ?? 0,
            hidesPhotos: !showsPhotos(each),
            takesNotes: !each.only_by_likes,
          }
        })
      })

      const open = Effect.fn("Feeds.open")(function* (id: UserId) {
        yield* wasHere(id)
        const now = yield* Clock.currentTimeMillis
        const viewer = yield* viewerOf(id)
        const shown = mayBeShown(id, viewer, now)
        const today = now - DAY

        /** On a row of `feed`. A skip from an earlier time doesn't count. */
        const isPast = sql`(COALESCE(skipped_at, 0) >= added_at)`
        const count = yield* sql`
          SELECT COUNT(*) AS sent, MIN(added_at) AS first,
            COALESCE(SUM(NOT ${isPast} AND (${shown})), 0) AS ahead
          FROM feed JOIN profiles ON profiles.user_id = shown_id
          WHERE feed.user_id = ${id} AND added_at > ${today}`.pipe(
          Effect.flatMap(decodeCount),
          Effect.flatMap(([count]) =>
            count === undefined ? Effect.die("A count without a row") : Effect.succeed(count),
          ),
          Effect.orDie,
        )
        // Whatever the filters say now, or they would be a way to get everyone.
        const room = Math.max(0, MOST_A_DAY - count.sent)
        // Looking for others reads everyone who fits, so it happens for several at once.
        const more = count.ahead > FEED_LOW ? 0 : Math.min(FEED_STEP, room)
        // Nobody asked at the same time, or the two together would add too many.
        const isAlone = sql`${count.sent} = (
          SELECT COUNT(*) FROM feed WHERE user_id = ${id} AND added_at > ${today})`
        if (more > 0 && viewer.agreed_to_score) {
          // Shuffled, so that nobody's place tells why they are here. Only new joiners come first.
          yield* sql`
            INSERT INTO feed (user_id, shown_id, added_at, place)
            SELECT ${id}, person, ${now}, ROW_NUMBER() OVER (
              ORDER BY why = 'new' DESC, was_skipped, turn)
            FROM (${ranked(id, viewer, now)}) WHERE pick <= ${more} AND ${isAlone}
            ON CONFLICT (user_id, shown_id)
              DO UPDATE SET added_at = excluded.added_at, place = excluded.place`.pipe(Effect.orDie)
        } else if (more > 0) {
          // New joiners open each group, because the first days decide whether they stay. Then
          // comes whoever liked them, which the app never says, unless they went past them
          // since. Then those they have not skipped, first the ones who were never in their
          // feed. Chance decides among these, because an order by the last visit gave everyone
          // the same ten, and counting how often someone was shown reads too many rows. Those
          // they skipped come last, so they are only here again when nobody else is left.
          yield* sql`
            INSERT INTO feed (user_id, shown_id, added_at, place)
            SELECT ${id}, person, ${now}, ROW_NUMBER() OVER (
              ORDER BY on_top DESC, likes_them DESC, skipped, seen_at, turn, person)
            FROM (
              SELECT *, is_new AND ROW_NUMBER() OVER (
                PARTITION BY is_new ORDER BY likes_them DESC, turn, person) <= ${NEW_ON_TOP} AS on_top
              FROM (SELECT profiles.user_id AS person,
                EXISTS (SELECT 1 FROM likes
                  WHERE from_id = profiles.user_id AND to_id = ${id}
                    AND liked_at > COALESCE(earlier.skipped_at, 0)) AS likes_them,
                COALESCE(earlier.skipped_at, 0) AS skipped,
                COALESCE(earlier.added_at, 0) AS seen_at,
                earlier.shown_id IS NULL AND set_up_at > ${now - Duration.toMillis(NEW_FOR)} AS is_new,
                RANDOM() AS turn
              FROM profiles LEFT JOIN feed AS earlier
                ON earlier.user_id = ${id} AND earlier.shown_id = profiles.user_id
              WHERE (${shown}))
            )
            WHERE seen_at <= ${today} AND ${isAlone}
            ORDER BY on_top DESC, likes_them DESC, skipped, seen_at, turn, person
            LIMIT ${more}
            ON CONFLICT (user_id, shown_id)
              DO UPDATE SET added_at = excluded.added_at, place = excluded.place`.pipe(Effect.orDie)
        }

        // Without anybody else, waiting would be for nothing.
        const { first } = count
        const isFull = room <= more
        const others =
          !isFull || first === null
            ? []
            : yield* sql`
                SELECT 1 FROM profiles
                WHERE (${shown}) AND NOT EXISTS (SELECT 1 FROM feed
                  WHERE feed.user_id = ${id} AND shown_id = profiles.user_id AND added_at > ${today})
                LIMIT 1`.pipe(Effect.orDie)
        const moreAt = others.length > 0 && first !== null ? first + DAY : null

        // When nobody new comes, they can look through the whole day again, also with other filters.
        const behind = isFull ? MOST_A_DAY : FEED_BEHIND
        const rows = yield* sql`
          SELECT profiles.*, ${onlyByLikes(sql, id, sql`profiles.user_id`)} AS only_by_likes,
            ${isPast} AS is_past
          FROM feed JOIN profiles ON profiles.user_id = shown_id
          WHERE feed.user_id = ${id} AND added_at > ${today}
            AND (NOT ${isPast} OR shown_id IN (
              SELECT shown_id FROM feed
              WHERE user_id = ${id} AND added_at > ${today} AND ${isPast}
              ORDER BY skipped_at DESC, added_at DESC, place DESC LIMIT ${behind}))
            AND (${shown})
          ORDER BY added_at, place`.pipe(Effect.flatMap(decodePeople), Effect.orDie)
        const people = yield* look(viewer, rows, now)
        const { min_age: minAge, max_age: maxAge, wants_to_meet: wantsToMeet } = viewer
        const filters = { minAge, maxAge, maxDistance: viewer.max_distance, wantsToMeet }
        const square = squareIn(viewer)
        const gonePast = rows.filter((each) => each.is_past).map((each) => each.user_id)
        return { people, gonePast, moreAt, filters, hasLocation: square !== null, square }
      })

      return Feeds.of({
        open,
        explain: Effect.fn("Feeds.explain")(function* (id) {
          const known = yield* sql`SELECT 1 FROM profiles WHERE user_id = ${id}`.pipe(Effect.orDie)
          if (known.length === 0) return []
          const viewer = yield* viewerOf(id)
          if (!viewer.agreed_to_score) return []
          const now = yield* Clock.currentTimeMillis
          return yield* sql`
            SELECT person AS id, COALESCE(name, '') AS name, why, was_skipped AS wasSkipped, fit,
              score, waiting, rank
            FROM (${ranked(id, viewer, now)})
            ORDER BY pick LIMIT ${MOST_A_DAY}`.pipe(Effect.flatMap(decodeRanked), Effect.orDie)
        }),
        wasHere,
        person: Effect.fn("Feeds.person")(function* (id, other, { unanswered }) {
          const now = yield* Clock.currentTimeMillis
          const rows = yield* sql`
            SELECT profiles.* FROM profiles
            WHERE user_id = ${other} AND closed_by IS NULL AND ${isReady}`.pipe(
            Effect.flatMap(decodePeople),
            Effect.orDie,
          )
          const [person] = yield* look(
            yield* viewerOf(id),
            rows,
            now,
            (each: typeof PersonRow.Type) => !(unanswered && each.seen_by === "withoutPhotos"),
          )
          return person ?? null
        }),
        among: Effect.fn("Feeds.among")(function* (id, others) {
          if (others.length === 0) return []
          const viewer = yield* viewerOf(id)
          const rows = yield* sql`
            SELECT profiles.* FROM profiles
            WHERE ${sql.in("user_id", others)} AND ${isThere(id, viewer)}`.pipe(
            Effect.flatMap(decodePeople),
            Effect.orDie,
          )
          const people = yield* look(viewer, rows, yield* Clock.currentTimeMillis)
          return others.flatMap((other) => people.filter((person) => person.id === other))
        }),
        skip: Effect.fn("Feeds.skip")(function* (id, others) {
          if (others.length === 0) return
          yield* sql`
            UPDATE feed SET skipped_at = ${yield* Clock.currentTimeMillis}
            WHERE user_id = ${id} AND ${sql.in("shown_id", others)}`.pipe(Effect.orDie)
        }),
        setFilters: Effect.fn("Feeds.setFilters")(function* (id, filters) {
          yield* sql`
            UPDATE profiles SET min_age = ${filters.minAge}, max_age = ${filters.maxAge},
              max_distance = ${filters.maxDistance},
              wants_to_meet = ${JSON.stringify(filters.wantsToMeet)}
            WHERE user_id = ${id}`.pipe(Effect.orDie)
        }),
        setSquare: Effect.fn("Feeds.setSquare")(function* (id, square) {
          yield* sql`
            UPDATE profiles SET square_north = ${square?.north ?? null},
              square_east = ${square?.east ?? null}
            WHERE user_id = ${id}`.pipe(Effect.orDie)
        }),
        seenBy: (id) => Effect.map(viewerOf(id), (viewer) => viewer.seen_by),
        hidingPhotos: Effect.fn("Feeds.hidingPhotos")(function* (ids) {
          if (ids.length === 0) return new Set()
          const rows = yield* sql`
            SELECT user_id FROM profiles
            WHERE seen_by = 'withoutPhotos' AND ${sql.in("user_id", ids)}`.pipe(
            Effect.flatMap(decodeIds),
            Effect.orDie,
          )
          return new Set(rows.map((row) => row.user_id))
        }),
        setSeenBy: Effect.fn("Feeds.setSeenBy")(function* (id, seenBy) {
          yield* sql`UPDATE profiles SET seen_by = ${seenBy} WHERE user_id = ${id}`.pipe(
            Effect.orDie,
          )
        }),
        cleanUp: Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis
          const old = now - Duration.toMillis(LIKES_STAY)
          return yield* runAll([
            sql`DELETE FROM likes WHERE liked_at <= ${old}`,
            // Their chat has ended a while ago, so they can meet again.
            sql`DELETE FROM matches WHERE rests_until <= ${now}`,
            // Where no chat ever opened. The others wait for its end, however long they keep it.
            sql`
              DELETE FROM matches WHERE matched_at <= ${old} AND rests_until IS NULL
                AND chat_id NOT IN (SELECT id FROM chats)`,
            sql`DELETE FROM feed WHERE added_at <= ${now - Duration.toMillis(SKIPS_STAY)}`,
            // Nobody is shown after so long, so there is no reason to know where they were.
            sql`
              UPDATE profiles SET square_north = NULL, square_east = NULL
              WHERE square_north IS NOT NULL AND COALESCE(last_active_at, 0) <= ${old}`,
          ])
        }).pipe(Effect.withSpan("Feeds.cleanUp")),
      })
    }),
  )
}
