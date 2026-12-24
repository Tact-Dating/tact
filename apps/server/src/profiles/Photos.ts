import {
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
  PHOTOS_A_DAY,
  type Photo,
  PhotoId,
  type PhotoRefusal,
  PhotoState,
  UserId,
} from "@tact/api"
import { Clock, Context, Data, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { Scrambler } from "../accounts/Scrambler.ts"
import { dayInCountry } from "../country.ts"
import { cleanJpeg } from "./jpeg.ts"
import { PhotoCheck } from "./PhotoCheck.ts"
import { PhotoFiles } from "./PhotoFiles.ts"

/** Below this, a photo looks bad on every phone. */
const SHORTEST_SIDE = 320

const DAY = Duration.toMillis(Duration.days(1))

/** Owners also see what is not shown to others yet, or refused. */
export type Viewer = "owner" | "others"

/** The answer when a photo can't be added. */
export class PhotoNotAdded extends Data.TaggedError("PhotoNotAdded")<{
  readonly reason: PhotoRefusal
}> {}

const decodePhotos = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ id: PhotoId, state: PhotoState })),
)
const decodeOwned = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ id: PhotoId, state: PhotoState, user_id: UserId })),
)
const decodeOwners = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ user_id: UserId })))
const decodeToDelete = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ photo_id: PhotoId, user_id: UserId })),
)

/** Photos on profiles: which ones there are, and who may load them. */
export class Photos extends Context.Service<
  Photos,
  {
    readonly add: (
      owner: UserId,
      id: PhotoId,
      jpeg: Uint8Array,
    ) => Effect.Effect<Photo, PhotoNotAdded>
    readonly remove: (owner: UserId, id: PhotoId) => Effect.Effect<void>
    readonly makeMain: (owner: UserId, id: PhotoId) => Effect.Effect<void>
    /** Wants a person to look at a refused photo. */
    readonly askPerson: (owner: UserId, id: PhotoId) => Effect.Effect<void>
    /** For the check and for moderators. */
    readonly decide: (id: PhotoId, state: PhotoState) => Effect.Effect<void>
    readonly listFor: (owner: UserId, viewer: Viewer) => Effect.Effect<ReadonlyArray<Photo>>
    /** What others may see of several people, with one question to the database. */
    readonly listForAll: (
      owners: ReadonlyArray<UserId>,
    ) => Effect.Effect<ReadonlyMap<UserId, ReadonlyArray<Photo>>>
    /** What a `path` from here leads to, or null when it is too old or made up. */
    readonly open: (id: PhotoId, query: URLSearchParams) => Effect.Effect<Uint8Array | null>
    /** Deletes the pictures whose photos are gone. Of one person, or of everyone. */
    readonly deleteFiles: (owner: UserId | "everyone") => Effect.Effect<void>
  }
>()("@tact/server/Photos") {
  static readonly layer = Layer.effect(
    Photos,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const files = yield* PhotoFiles
      const check = yield* PhotoCheck
      const scrambler = yield* Scrambler

      const keyOf = (id: PhotoId, viewer: string, until: string) =>
        scrambler.scramble("photo", `${id}:${viewer}:${until}`)

      const withPath = Effect.fnUntraced(function* (
        photo: Pick<Photo, "id" | "state">,
        viewer: Viewer,
      ) {
        // The same all day, so that phones don't load a photo again and again.
        const today = Math.floor((yield* Clock.currentTimeMillis) / DAY)
        const until = String((today + 2) * DAY)
        const key = yield* keyOf(photo.id, viewer, until)
        const query = new URLSearchParams({ for: viewer, until, key })
        return { ...photo, path: `/photos/${photo.id}?${query}` } satisfies Photo
      })

      const listFor = Effect.fn("Photos.listFor")(function* (owner: UserId, viewer: Viewer) {
        const rows = yield* sql`
          SELECT id, state FROM photos WHERE user_id = ${owner}
            ${viewer === "owner" ? sql`` : sql`AND state IN ('shown', 'blurred')`}
          ORDER BY place`.pipe(Effect.flatMap(decodePhotos), Effect.orDie)
        return yield* Effect.forEach(rows, (photo) => withPath(photo, viewer))
      })

      const listForAll = Effect.fn("Photos.listForAll")(function* (owners: ReadonlyArray<UserId>) {
        // As one value, because a question can hold only a hundred.
        const rows = yield* sql`
          SELECT id, state, user_id FROM photos
          WHERE user_id IN (SELECT value FROM json_each(${JSON.stringify(owners)}))
            AND state IN ('shown', 'blurred')
          ORDER BY place`.pipe(Effect.flatMap(decodeOwned), Effect.orDie)
        const signed = yield* Effect.forEach(rows, ({ id, state, user_id }) =>
          Effect.map(withPath({ id, state }, "others"), (photo) => ({ photo, user_id })),
        )
        return new Map(
          [...Map.groupBy(signed, (row) => row.user_id)].map(([owner, all]) => [
            owner,
            all.map(({ photo }) => photo),
          ]),
        )
      })

      const deleteFiles = Effect.fn("Photos.deleteFiles")(function* (owner: UserId | "everyone") {
        const waiting = yield* sql`
          SELECT photo_id, user_id FROM photo_files_to_delete
          WHERE photo_id NOT IN (SELECT id FROM photos)
            ${owner === "everyone" ? sql`` : sql`AND user_id = ${owner}`}
          ORDER BY user_id LIMIT 300`.pipe(Effect.flatMap(decodeToDelete), Effect.orDie)
        const owners = Map.groupBy(waiting, (row) => row.user_id)
        yield* Effect.forEach(
          owners,
          ([userId, rows]) =>
            Effect.gen(function* () {
              const ids = rows.map((row) => row.photo_id)
              yield* files.remove(userId, ids)
              yield* sql`
                DELETE FROM photo_files_to_delete WHERE photo_id IN ${sql.in(ids)}`.pipe(
                Effect.orDie,
              )
            }).pipe(
              // The rows are still there, so the next hour tries again.
              Effect.catchCause((cause) => Effect.logError("Pictures were not deleted", cause)),
            ),
          { concurrency: 5, discard: true },
        )
      })

      const isMine = (owner: UserId, id: PhotoId) => sql`id = ${id} AND user_id = ${owner}`

      const remove = Effect.fn("Photos.remove")(function* (owner: UserId, id: PhotoId) {
        yield* sql`
          INSERT OR IGNORE INTO photo_files_to_delete (photo_id, user_id)
          SELECT id, user_id FROM photos WHERE ${isMine(owner, id)}`.pipe(Effect.orDie)
        yield* sql`DELETE FROM photos WHERE ${isMine(owner, id)}`.pipe(Effect.orDie)
        yield* deleteFiles(owner)
      })

      /** False once they have added too many today. */
      const countToday = Effect.fnUntraced(function* (owner: UserId) {
        const today = dayInCountry(yield* Clock.currentTimeMillis)
        const counted = yield* sql`
          UPDATE profiles SET photo_day = ${today},
            photo_count = CASE WHEN photo_day = ${today} THEN photo_count + 1 ELSE 1 END
          WHERE user_id = ${owner}
            AND (photo_day IS NOT ${today} OR photo_count < ${PHOTOS_A_DAY})
          RETURNING user_id`.pipe(Effect.orDie)
        return counted.length > 0
      })

      const stateOf = (owner: UserId, id: PhotoId) =>
        sql`SELECT id, state FROM photos WHERE ${isMine(owner, id)}`.pipe(
          Effect.flatMap(decodePhotos),
          Effect.map(([photo]) => photo),
          Effect.orDie,
        )

      const add = Effect.fn("Photos.add")(function* (owner: UserId, id: PhotoId, jpeg: Uint8Array) {
        if (jpeg.length > MAX_PHOTO_BYTES) return yield* new PhotoNotAdded({ reason: "unreadable" })
        const clean = cleanJpeg(jpeg)
        if (clean === null) return yield* new PhotoNotAdded({ reason: "unreadable" })
        if (Math.min(clean.width, clean.height) < SHORTEST_SIDE) {
          return yield* new PhotoNotAdded({ reason: "tooSmall" })
        }
        if (!(yield* countToday(owner))) return yield* new PhotoNotAdded({ reason: "tooManyToday" })

        // The row comes first. A picture without one would never be deleted.
        const now = yield* Clock.currentTimeMillis
        yield* sql`
          INSERT INTO photos (id, user_id, place, state, added_at)
          SELECT ${id}, ${owner}, COALESCE(MAX(place), 0) + 1, 'checking', ${now}
          FROM photos WHERE user_id = ${owner} HAVING COUNT(*) < ${MAX_PHOTOS}
          ON CONFLICT (id) DO NOTHING`.pipe(Effect.orDie)
        const added = yield* stateOf(owner, id)
        if (added === undefined) return yield* new PhotoNotAdded({ reason: "noRoom" })
        // Sent again after a lost answer. A checked photo can't be swapped for another.
        if (added.state !== "checking") return yield* withPath(added, "owner")

        yield* files.put(owner, id, clean.bytes).pipe(Effect.onError(() => remove(owner, id)))
        const state = yield* check.look(clean.bytes)
        yield* sql`
          UPDATE photos SET state = ${state} WHERE ${isMine(owner, id)} AND state = 'checking'`.pipe(
          Effect.orDie,
        )
        // Removed while it was still on its way, maybe together with the account.
        if ((yield* stateOf(owner, id)) === undefined) {
          yield* files.remove(owner, [id])
          return yield* new PhotoNotAdded({ reason: "noRoom" })
        }
        return yield* withPath({ id, state }, "owner")
      })

      return Photos.of({
        add,
        remove,
        listFor,
        listForAll,
        deleteFiles,
        makeMain: Effect.fn("Photos.makeMain")(function* (owner, id) {
          yield* sql`
            UPDATE photos SET place = (SELECT MIN(place) FROM photos WHERE user_id = ${owner}) - 1
            WHERE ${isMine(owner, id)}`.pipe(Effect.orDie)
        }),
        askPerson: Effect.fn("Photos.askPerson")(function* (owner, id) {
          yield* sql`
            UPDATE photos SET state = 'asked'
            WHERE ${isMine(owner, id)} AND state = 'refused'`.pipe(Effect.orDie)
        }),
        decide: Effect.fn("Photos.decide")(function* (id, state) {
          yield* sql`UPDATE photos SET state = ${state} WHERE id = ${id}`.pipe(Effect.orDie)
        }),
        open: Effect.fn("Photos.open")(function* (id, query) {
          const [viewer, until, key] = ["for", "until", "key"].map((name) => query.get(name) ?? "")
          const now = yield* Clock.currentTimeMillis
          if (viewer === undefined || until === undefined || !(Number(until) > now)) return null
          if ((yield* keyOf(id, viewer, until)) !== key) return null
          // A path can be older than a refusal or a withdrawn consent.
          const [owner] = yield* sql`
            SELECT user_id FROM photos WHERE id = ${id}
              ${
                viewer === "owner"
                  ? sql``
                  : sql`AND state IN ('shown', 'blurred') AND EXISTS (SELECT 1 FROM consents
                      WHERE consents.user_id = photos.user_id AND about = 'matching'
                        AND withdrawn_at IS NULL)`
              }`.pipe(Effect.flatMap(decodeOwners), Effect.orDie)
          return owner === undefined ? null : yield* files.get(owner.user_id, id)
        }),
      })
    }),
  )
}
