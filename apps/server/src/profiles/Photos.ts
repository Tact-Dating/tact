import {
  AfterNo,
  APPEAL_WITHIN,
  type Caption,
  Captions,
  type DecisionId,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
  MAX_VIDEO_BYTES,
  PHOTOS_A_DAY,
  Photo,
  PhotoId,
  type PhotoRefusal,
  PhotoState,
  ReportId,
  UserId,
  Video,
  type VideoTopic,
} from "@tact/api"
import { Clock, Context, Data, Duration, Effect, Layer, Schema, Stream, Struct } from "effect"
import { SqlClient } from "effect/sql"
import { Scrambler } from "../accounts/Scrambler.ts"
import { dayInCountry } from "../country.ts"
import { type More, moreIf, runAll } from "../runAll.ts"
import { cleanJpeg } from "./jpeg.ts"
import { cleanMp4 } from "./mp4.ts"
import { orUnsure, PhotoCheck, type Verdict } from "./PhotoCheck.ts"
import { PhotoFiles, VIDEO_PART } from "./PhotoFiles.ts"
import { TakenDown } from "./TakenDown.ts"

/** Below this, a photo looks bad on every phone. */
export const SHORTEST_SIDE = 320

const HOUR = Duration.toMillis(Duration.hours(1))
const DAY = Duration.toMillis(Duration.days(1))

/**
 * Owners also see what is not shown to others yet, or refused, and so do moderators. With
 * the id of a report, a path leads to its copy and not to the photo itself.
 */
export type Viewer = "owner" | "others" | "moderator" | ReportId
const isReportId = Schema.is(ReportId)

/** Whether nothing that was loaded for this viewer may stay on the computer. */
export const leavesNoCopy = (query: URLSearchParams) =>
  query.get("for") !== "owner" && query.get("for") !== "others"

/** One photo or video, for moderators. */
export const ProfileFile = Schema.Struct({
  id: PhotoId,
  isVideo: Schema.Boolean,
  state: PhotoState,
  /** Of a video, in bytes. */
  length: Schema.NullOr(Schema.Int),
  /** What others read while they watch a video. Reports from before there were any lack it. */
  captions: Schema.Array(Schema.String).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
})
export type ProfileFile = typeof ProfileFile.Type
/** A ProfileFile as the database gives it, with FILE_COLUMNS. */
export const ProfileFileRow = Schema.Struct({
  ...ProfileFile.fields,
  isVideo: Schema.BooleanFromBit,
  captions: Schema.fromJsonString(Schema.Array(Schema.String)),
})
export const FILE_COLUMNS = `id, kind = 'video' AS isVideo, state, length,
  (SELECT json_group_array(value ->> 'text') FROM json_each(photos.captions)) AS captions`
const decodeFiles = Schema.decodeUnknownEffect(Schema.Array(ProfileFileRow))

/** The answer when a photo can't be added. */
export class PhotoNotAdded extends Data.TaggedError("PhotoNotAdded")<{
  readonly reason: PhotoRefusal
}> {}

const PhotoRow = Schema.Struct({
  ...Struct.omit(Photo.fields, ["path", "afterNo"]),
  afterNo: Schema.optionalKey(Schema.NullOr(AfterNo)),
})
const decodePhotos = Schema.decodeUnknownEffect(Schema.Array(PhotoRow))
const decodeOwned = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({ ...Struct.omit(Photo.fields, ["path", "afterNo"]), user_id: UserId }),
  ),
)
const VideoRow = Schema.Struct({
  ...Struct.omit(Video.fields, ["path", "captions", "afterNo"]),
  afterNo: PhotoRow.fields.afterNo,
  captions: Schema.NullOr(Schema.fromJsonString(Captions)),
  user_id: UserId,
  length: Schema.Int,
})
const decodeVideos = Schema.decodeUnknownEffect(Schema.Array(VideoRow))
const decodeStates = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ state: PhotoState })))
const decodeOwners = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ owner: Schema.Union([UserId, ReportId]) })),
)
const decodeLengths = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ length: Schema.Int })),
)
const decodeToDelete = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ photo_id: PhotoId, user_id: UserId })),
)
const decodeChecking = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      id: PhotoId,
      user_id: UserId,
    }),
  ),
)

/** How many the clean-up takes at once. */
const FILES_AT_ONCE = 300
const OWNERS_AT_ONCE = 100

/** A video that someone may load. */
export interface OpenVideo {
  readonly length: number
  /** Both ends are part of it. */
  readonly read: (first: number, last: number) => Stream.Stream<Uint8Array>
}

/** Reads from a file that is stored in parts of the same size. */
export const readParts = (
  size: number,
  first: number,
  last: number,
  get: (part: number) => Effect.Effect<Uint8Array | null>,
) =>
  Stream.range(Math.floor(first / size), Math.floor(last / size)).pipe(
    Stream.mapEffect((part) =>
      Effect.map(get(part), (bytes) => {
        const start = part * size
        return (bytes ?? new Uint8Array()).subarray(Math.max(0, first - start), last - start + 1)
      }),
    ),
  )

/** Photos and videos on profiles: which ones there are, and who may load them. */
export class Photos extends Context.Service<
  Photos,
  {
    readonly add: (
      owner: UserId,
      id: PhotoId,
      jpeg: Uint8Array,
      blur?: string | null,
    ) => Effect.Effect<Photo, PhotoNotAdded>
    /** Takes the place of the last video. */
    readonly addVideo: (
      owner: UserId,
      id: PhotoId,
      topic: VideoTopic,
      mp4: Uint8Array,
      blur?: string | null,
    ) => Effect.Effect<Video, PhotoNotAdded>
    /** Only where there is none yet. */
    readonly blur: (owner: UserId, id: PhotoId, blur: string) => Effect.Effect<void>
    readonly caption: (
      owner: UserId,
      id: PhotoId,
      captions: ReadonlyArray<Caption>,
    ) => Effect.Effect<void>
    readonly remove: (owner: UserId, id: PhotoId) => Effect.Effect<void>
    readonly makeMain: (owner: UserId, id: PhotoId) => Effect.Effect<void>
    /** Those that are not in the list come after it, in the order they had. */
    readonly order: (owner: UserId, ids: ReadonlyArray<PhotoId>) => Effect.Effect<void>
    /** Wants a person to look at a refused photo. Does nothing when one has. */
    readonly askPerson: (owner: UserId, id: PhotoId) => Effect.Effect<void>
    /** Wants a second look after a person has refused it. Does nothing after that one. */
    readonly appeal: (owner: UserId, id: PhotoId, note: string) => Effect.Effect<void>
    /** For moderators, with their decision when they refuse it. */
    readonly decide: (id: PhotoId, state: PhotoState, decision?: DecisionId) => Effect.Effect<void>
    /** The same after an appeal, for each photo that this decision was about. */
    readonly decideAgain: (decision: DecisionId, state: PhotoState) => Effect.Effect<void>
    /** Everything on a profile, also what others don't see. The video comes last. */
    readonly filesOf: (owner: UserId) => Effect.Effect<ReadonlyArray<ProfileFile>>
    /** Where a viewer loads a file from. */
    readonly pathFor: (
      file: Pick<ProfileFile, "id" | "isVideo">,
      viewer: Viewer,
    ) => Effect.Effect<string>
    /** Copies files to a report, so that they outlive the profile. */
    readonly copyTo: (
      report: ReportId,
      owner: UserId,
      all: ReadonlyArray<ProfileFile>,
    ) => Effect.Effect<void>
    readonly listFor: (owner: UserId, viewer: Viewer) => Effect.Effect<ReadonlyArray<Photo>>
    /** What others may see of several people, with one question to the database. */
    readonly listForAll: (
      owners: ReadonlyArray<UserId>,
    ) => Effect.Effect<ReadonlyMap<UserId, ReadonlyArray<Photo>>>
    readonly videoFor: (owner: UserId, viewer: Viewer) => Effect.Effect<Video | null>
    /** What others may see of several people. */
    readonly videosForAll: (
      owners: ReadonlyArray<UserId>,
    ) => Effect.Effect<ReadonlyMap<UserId, Video>>
    /** What a `path` from here leads to, or null when it is too old or made up. */
    readonly open: (id: PhotoId, query: URLSearchParams) => Effect.Effect<Uint8Array | null>
    readonly openVideo: (id: PhotoId, query: URLSearchParams) => Effect.Effect<OpenVideo | null>
    /** Deletes the pictures whose photos are gone. Of one person, or of everyone. */
    readonly deleteFiles: (owner: UserId) => Effect.Effect<void>
    /** The same for everyone, but dies if a picture is still there afterwards. */
    readonly cleanUp: Effect.Effect<More>
  }
>()("@tact/server/Photos") {
  static readonly layer = Layer.effect(
    Photos,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const files = yield* PhotoFiles
      const check = yield* PhotoCheck
      const scrambler = yield* Scrambler
      const takenDown = yield* TakenDown

      const keyOf = (id: PhotoId, viewer: string, until: string) =>
        scrambler.scramble("photo", `${id}:${viewer}:${until}`)

      const pathTo = Effect.fnUntraced(function* (
        kind: "photos" | "videos",
        id: PhotoId,
        viewer: Viewer,
      ) {
        // The same all day, so that phones don't load a photo again and again.
        const today = Math.floor((yield* Clock.currentTimeMillis) / DAY)
        const until = String((today + 2) * DAY)
        const key = yield* keyOf(id, viewer, until)
        const query = new URLSearchParams({ for: viewer, until, key })
        return `/${kind}/${id}?${query}`
      })
      const withPath = (photo: Omit<Photo, "path">, viewer: Viewer) =>
        Effect.map(pathTo("photos", photo.id, viewer), (path): Photo => ({ ...photo, path }))
      const videoOf = (
        { user_id: _, length: __, captions, afterNo, ...video }: typeof VideoRow.Type,
        viewer: Viewer,
      ) =>
        Effect.map(
          pathTo("videos", video.id, viewer),
          (path): Video => ({
            ...video,
            ...(afterNo && { afterNo }),
            captions: captions ?? [],
            path,
          }),
        )

      /** Whether they can still appeal, on a row of `photos` that a person refused. */
      const afterNo = Effect.map(
        Clock.currentTimeMillis,
        (now) => sql`CASE WHEN state <> 'refused' OR decision_id IS NULL THEN NULL
          WHEN EXISTS (SELECT 1 FROM decisions WHERE decisions.id = photos.decision_id
            AND appealed_at IS NULL AND decided_at > ${now - Duration.toMillis(APPEAL_WITHIN)})
          THEN 'appeal' ELSE 'nothing' END AS afterNo`,
      )

      const listFor = Effect.fn("Photos.listFor")(function* (owner: UserId, viewer: Viewer) {
        const rows = yield* sql`
          SELECT id, state, blur, ${yield* afterNo} FROM photos
          WHERE user_id = ${owner} AND kind = 'photo'
            ${viewer === "owner" ? sql`` : sql`AND state IN ('shown', 'blurred')`}
          ORDER BY place`.pipe(Effect.flatMap(decodePhotos), Effect.orDie)
        return yield* Effect.forEach(rows, ({ afterNo, ...photo }) =>
          withPath({ ...photo, ...(afterNo && { afterNo }) }, viewer),
        )
      })

      /** Nobody else sees those of people who withdrew their consent or were closed. */
      const isForOthers = sql`state IN ('shown', 'blurred')
        AND EXISTS (SELECT 1 FROM consents WHERE consents.user_id = photos.user_id
          AND about = 'matching' AND withdrawn_at IS NULL)
        AND EXISTS (SELECT 1 FROM profiles WHERE profiles.user_id = photos.user_id
          AND closed_by IS NULL)`

      const listForAll = Effect.fn("Photos.listForAll")(function* (owners: ReadonlyArray<UserId>) {
        // As one value, because a question can hold only a hundred.
        const rows = yield* sql`
          SELECT id, state, blur, user_id FROM photos
          WHERE user_id IN (SELECT value FROM json_each(${JSON.stringify(owners)}))
            AND kind = 'photo' AND ${isForOthers}
          ORDER BY place`.pipe(Effect.flatMap(decodeOwned), Effect.orDie)
        const signed = yield* Effect.forEach(rows, ({ user_id, ...row }) =>
          Effect.map(withPath(row, "others"), (photo) => ({ photo, user_id })),
        )
        return new Map(
          [...Map.groupBy(signed, (row) => row.user_id)].map(([owner, all]) => [
            owner,
            all.map(({ photo }) => photo),
          ]),
        )
      })

      // While a new video is on its way, there are two.
      const videoFor = Effect.fn("Photos.videoFor")(function* (owner: UserId, viewer: Viewer) {
        const [row] = yield* sql`
          SELECT *, ${yield* afterNo} FROM photos WHERE user_id = ${owner} AND kind = 'video'
            ${viewer === "owner" ? sql`` : sql`AND state IN ('shown', 'blurred')`}
          ORDER BY added_at DESC LIMIT 1`.pipe(Effect.flatMap(decodeVideos), Effect.orDie)
        return row === undefined ? null : yield* videoOf(row, viewer)
      })

      const videosForAll = Effect.fn("Photos.videosForAll")(function* (
        owners: ReadonlyArray<UserId>,
      ) {
        const rows = yield* sql`
          SELECT * FROM photos
          WHERE user_id IN (SELECT value FROM json_each(${JSON.stringify(owners)}))
            AND kind = 'video' AND ${isForOthers}
          ORDER BY added_at`.pipe(Effect.flatMap(decodeVideos), Effect.orDie)
        const signed = yield* Effect.forEach(rows, (row) =>
          Effect.map(videoOf(row, "others"), (video) => [row.user_id, video] as const),
        )
        return new Map(signed)
      })

      const deleteWaiting = Effect.fnUntraced(function* (owner: UserId | "everyone") {
        const waiting = yield* sql`
          SELECT photo_id, user_id FROM photo_files_to_delete
          WHERE photo_id NOT IN (SELECT id FROM photos)
            ${owner === "everyone" ? sql`` : sql`AND user_id = ${owner}`}
          ORDER BY user_id LIMIT ${FILES_AT_ONCE}`.pipe(
          Effect.flatMap(decodeToDelete),
          Effect.orDie,
        )
        const owners = Map.groupBy(waiting, (row) => row.user_id)
        yield* runAll(
          [...owners].map(([userId, rows]) =>
            Effect.gen(function* () {
              const ids = rows.map((row) => row.photo_id)
              yield* files.remove(userId, ids)
              yield* sql`DELETE FROM photo_files_to_delete WHERE photo_id IN ${sql.in(ids)}`
            }),
          ),
          { concurrency: 5 },
        )
        return moreIf(waiting.length === FILES_AT_ONCE)
      })
      const deleteFiles = Effect.fn("Photos.deleteFiles")((owner: UserId) =>
        deleteWaiting(owner).pipe(
          Effect.asVoid,
          // The rows are still there, so the hourly clean-up tries again.
          Effect.catchCause((cause) => Effect.logError("Pictures were not deleted", cause)),
        ),
      )

      const isMine = (owner: UserId, id: PhotoId) => sql`id = ${id} AND user_id = ${owner}`

      const stateIs = (state: PhotoState, now: number, decision: DecisionId | null = null) =>
        sql`state = ${state}, refused_at = ${state === "refused" ? now : null},
          decision_id = ${decision}`

      const isChecking = (owner: UserId, id: PhotoId) =>
        sql`${isMine(owner, id)} AND state = 'checking'`
      const removeWhere = Effect.fnUntraced(function* (
        owner: UserId,
        which: ReturnType<typeof isMine>,
      ) {
        yield* sql`
          INSERT OR IGNORE INTO photo_files_to_delete (photo_id, user_id)
          SELECT id, user_id FROM photos WHERE ${which}`.pipe(Effect.orDie)
        yield* sql`DELETE FROM photos WHERE ${which}`.pipe(Effect.orDie)
        yield* deleteFiles(owner)
      })
      const remove = Effect.fn("Photos.remove")((owner: UserId, id: PhotoId) =>
        removeWhere(owner, isMine(owner, id)),
      )

      /**
       * Photos whose file never arrived, because the server stopped in between. They would take
       * up a place for ever. Others can be "checking" for long, so only the last days are looked at.
       * With very many, each run takes others by chance, and all get their turn in those days.
       */
      const removeBroken = Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis
        const checking = yield* sql`
          SELECT id, user_id FROM photos
          WHERE state = 'checking' AND added_at BETWEEN ${now - 2 * DAY} AND ${now - HOUR}
          ORDER BY RANDOM() LIMIT ${FILES_AT_ONCE}`.pipe(Effect.flatMap(decodeChecking))
        yield* runAll(
          checking.map(({ id, user_id: owner }) =>
            Effect.gen(function* () {
              if (!(yield* files.has(owner, id))) yield* removeWhere(owner, isChecking(owner, id))
            }),
          ),
          { concurrency: 5 },
        )
      })

      /** Refused ones, once it is too late to ask for another look. */
      const removeRefused = Effect.gen(function* () {
        const before = (yield* Clock.currentTimeMillis) - Duration.toMillis(APPEAL_WITHIN)
        const isOld = sql`state = 'refused' AND refused_at <= ${before}`
        const owners = yield* sql`
          SELECT DISTINCT user_id AS owner FROM photos WHERE ${isOld} LIMIT ${OWNERS_AT_ONCE}`.pipe(
          Effect.flatMap(decodeOwners),
        )
        yield* runAll(
          owners.map(({ owner }) =>
            removeWhere(UserId.make(owner), sql`user_id = ${owner} AND ${isOld}`),
          ),
          { concurrency: 5 },
        )
        return moreIf(owners.length === OWNERS_AT_ONCE)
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

      const photoOf = Effect.fnUntraced(function* (owner: UserId, id: PhotoId) {
        return (yield* listFor(owner, "owner")).find((photo) => photo.id === id)
      })

      /**
       * Stores a file whose row is there already, and says what the check thinks of it. The
       * phone may send the same one twice at once, when it doesn't know if the first arrived.
       */
      const keep = Effect.fnUntraced(function* (
        owner: UserId,
        id: PhotoId,
        store: Effect.Effect<boolean>,
        look: Effect.Effect<Verdict>,
        /** When a moderator has refused the same one from them before. */
        decision: DecisionId | null = null,
      ) {
        const isStored = yield* store.pipe(
          Effect.onError(() => removeWhere(owner, isChecking(owner, id))),
        )
        if (!isStored) return yield* new PhotoNotAdded({ reason: "noRoom" })
        const state = yield* orUnsure(look)
        const now = yield* Clock.currentTimeMillis
        const kept = yield* sql`
          UPDATE photos SET ${stateIs(state, now, decision)} WHERE ${isChecking(owner, id)}
          RETURNING id`.pipe(Effect.orDie)
        if (kept.length === 0) {
          const [decided] = yield* sql`
            SELECT state FROM photos WHERE ${isMine(owner, id)}`.pipe(
            Effect.flatMap(decodeStates),
            Effect.orDie,
          )
          if (decided !== undefined) return decided.state
          // Removed while it was still on its way, maybe together with the account.
          yield* sql`
            INSERT OR IGNORE INTO photo_files_to_delete (photo_id, user_id)
            VALUES (${id}, ${owner})`.pipe(Effect.orDie)
          yield* deleteFiles(owner)
          return yield* new PhotoNotAdded({ reason: "noRoom" })
        }
        return state
      })

      const add = Effect.fn("Photos.add")(function* (
        owner: UserId,
        id: PhotoId,
        jpeg: Uint8Array,
        blur: string | null = null,
      ) {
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
          INSERT INTO photos (id, user_id, place, state, added_at, blur)
          SELECT ${id}, ${owner}, COALESCE(MAX(place), 0) + 1, 'checking', ${now}, ${blur}
          FROM photos WHERE user_id = ${owner} AND kind = 'photo' HAVING COUNT(*) < ${MAX_PHOTOS}
          ON CONFLICT (id) DO NOTHING`.pipe(Effect.orDie)
        const added = yield* photoOf(owner, id)
        if (added === undefined) return yield* new PhotoNotAdded({ reason: "noRoom" })
        // Sent again after a lost answer. A checked photo can't be swapped for another.
        if (added.state !== "checking") return added

        const known = yield* takenDown.find(owner, clean.bytes)
        const state = yield* keep(
          owner,
          id,
          files.put(owner, id, clean.bytes),
          known === null ? check.look(id, clean.bytes) : Effect.succeed("refused"),
          known?.own,
        )
        return (yield* photoOf(owner, id)) ?? { ...added, state }
      })

      const addVideo = Effect.fn("Photos.addVideo")(function* (
        owner: UserId,
        id: PhotoId,
        topic: VideoTopic,
        mp4: Uint8Array,
        blur: string | null = null,
      ) {
        const clean = mp4.length > MAX_VIDEO_BYTES ? null : cleanMp4(mp4)
        if (clean === null) return yield* new PhotoNotAdded({ reason: "unreadable" })
        if (!(yield* countToday(owner))) return yield* new PhotoNotAdded({ reason: "tooManyToday" })
        const { bytes, seconds } = clean
        const now = yield* Clock.currentTimeMillis
        yield* sql`
          INSERT INTO photos (id, user_id, kind, place, state, added_at, topic, seconds, length, blur)
          VALUES (${id}, ${owner}, 'video', 0, 'checking', ${now}, ${topic}, ${seconds},
            ${bytes.length}, ${blur})
          ON CONFLICT (id) DO NOTHING`.pipe(Effect.orDie)
        const video = sql`
          SELECT * FROM photos WHERE ${isMine(owner, id)} AND kind = 'video'`.pipe(
          Effect.flatMap(decodeVideos),
          Effect.map(([row]) => row),
          Effect.orDie,
        )
        const added = yield* video
        if (added === undefined) return yield* new PhotoNotAdded({ reason: "noRoom" })
        if (added.state !== "checking") return yield* videoOf(added, "owner")
        if (added.length !== bytes.length) return yield* new PhotoNotAdded({ reason: "noRoom" })

        const state = yield* keep(
          owner,
          id,
          files.putVideo(owner, id, bytes),
          check.watch(id, bytes, seconds),
        )
        const others = yield* sql`
          SELECT * FROM photos WHERE user_id = ${owner} AND kind = 'video' AND id <> ${id}
            AND added_at <= ${now}`.pipe(Effect.flatMap(decodeVideos), Effect.orDie)
        yield* Effect.forEach(others, (other) => remove(owner, other.id), { discard: true })
        return yield* videoOf({ ...added, state }, "owner")
      })

      const filesOf = Effect.fn("Photos.filesOf")(function* (owner: UserId) {
        return yield* sql`
          SELECT ${sql.literal(FILE_COLUMNS)} FROM photos
          WHERE user_id = ${owner} ORDER BY isVideo, place`.pipe(
          Effect.flatMap(decodeFiles),
          Effect.orDie,
        )
      })

      const copyTo = Effect.fn("Photos.copyTo")(function* (
        report: ReportId,
        owner: UserId,
        all: ReadonlyArray<ProfileFile>,
      ) {
        for (const { id, isVideo, length } of all) {
          if (!isVideo) {
            const jpeg = yield* files.get(owner, id)
            if (jpeg !== null) yield* files.put(report, id, jpeg)
            continue
          }
          const video = new Uint8Array(length ?? 0)
          for (let start = 0; start < video.length; start += VIDEO_PART) {
            const part = yield* files.getVideoPart(owner, id, start / VIDEO_PART)
            if (part !== null) video.set(part, start)
          }
          yield* files.putVideo(report, id, video)
        }
      })

      /** Who owns what a `path` leads to, or undefined when it is not to be loaded. */
      const ownerFor = Effect.fnUntraced(function* (id: PhotoId, query: URLSearchParams) {
        const [viewer, until, key] = ["for", "until", "key"].map((name) => query.get(name) ?? "")
        const now = yield* Clock.currentTimeMillis
        if (viewer === undefined || until === undefined || !(Number(until) > now)) return undefined
        if ((yield* keyOf(id, viewer, until)) !== key) return undefined
        // A path can be older than a refusal or a withdrawn consent.
        const [found] = yield* sql`${rowFor(id, viewer)}`.pipe(
          Effect.flatMap(decodeOwners),
          Effect.orDie,
        )
        return found?.owner
      })

      const rowFor = (id: PhotoId, viewer: string) => {
        if (isReportId(viewer)) {
          return sql`SELECT id AS owner FROM reports
            WHERE id = ${viewer} AND locked_at IS NULL AND copies_deleted_at IS NULL`
        }
        const photo = sql`SELECT user_id AS owner FROM photos WHERE id = ${id}`
        if (viewer === "owner") return photo
        if (viewer === "moderator") {
          return sql`${photo} AND NOT EXISTS (SELECT 1 FROM reports
            WHERE about_id = photos.user_id AND locked_at IS NOT NULL)`
        }
        return sql`${photo} AND ${isForOthers}`
      }

      /** How long a video is. The ids of reports and people look the same, so the viewer counts. */
      const lengthOf = (id: PhotoId, viewer: string) =>
        (isReportId(viewer)
          ? sql`SELECT value ->> 'length' AS length FROM reports, json_each(files)
              WHERE reports.id = ${viewer} AND value ->> 'id' = ${id} AND value ->> 'isVideo'
              UNION ALL SELECT value -> 'clip' ->> 'length' FROM reports, json_each(messages)
              WHERE reports.id = ${viewer} AND value ->> 'id' = ${id}
                AND value -> 'clip' ->> 'length' IS NOT NULL`
          : sql`SELECT length FROM photos WHERE id = ${id} AND kind = 'video'`
        ).pipe(
          Effect.flatMap(decodeLengths),
          Effect.map(([video]) => video?.length),
          Effect.orDie,
        )

      return Photos.of({
        add,
        addVideo,
        videoFor,
        videosForAll,
        remove,
        listFor,
        listForAll,
        filesOf,
        copyTo,
        pathFor: ({ id, isVideo }, viewer) => pathTo(isVideo ? "videos" : "photos", id, viewer),
        deleteFiles,
        cleanUp: runAll([removeBroken, removeRefused, deleteWaiting("everyone")]).pipe(
          Effect.withSpan("Photos.cleanUp"),
        ),
        makeMain: Effect.fn("Photos.makeMain")(function* (owner, id) {
          yield* sql`
            UPDATE photos SET place = 
              (SELECT MIN(place) FROM photos WHERE user_id = ${owner} AND kind = 'photo') - 1
            WHERE ${isMine(owner, id)} AND kind = 'photo'`.pipe(Effect.orDie)
        }),
        order: Effect.fn("Photos.order")(function* (owner, ids) {
          yield* sql`
            WITH wanted AS (SELECT key AS at, value AS id FROM json_each(${JSON.stringify(ids)})),
            ordered AS (
              SELECT photos.id, ROW_NUMBER() OVER (ORDER BY wanted.at IS NULL, wanted.at, place) AS at
              FROM photos LEFT JOIN wanted ON wanted.id = photos.id
              WHERE user_id = ${owner} AND kind = 'photo'
            )
            UPDATE photos SET place = ordered.at FROM ordered WHERE ordered.id = photos.id`.pipe(
            Effect.orDie,
          )
        }),
        caption: Effect.fn("Photos.caption")(function* (owner, id, captions) {
          yield* sql`
            UPDATE photos SET captions = ${JSON.stringify(captions)}
            WHERE ${isMine(owner, id)} AND kind = 'video'`.pipe(Effect.orDie)
        }),
        blur: Effect.fn("Photos.blur")(function* (owner, id, blur) {
          yield* sql`
            UPDATE photos SET blur = ${blur} WHERE ${isMine(owner, id)} AND blur IS NULL`.pipe(
            Effect.orDie,
          )
        }),
        askPerson: Effect.fn("Photos.askPerson")(function* (owner, id) {
          yield* sql`
            UPDATE photos SET state = 'asked', refused_at = NULL
            WHERE ${isMine(owner, id)} AND state = 'refused' AND decision_id IS NULL`.pipe(
            Effect.orDie,
          )
        }),
        appeal: Effect.fn("Photos.appeal")(function* (owner, id, note) {
          const now = yield* Clock.currentTimeMillis
          const isOpen = sql`about_id = ${owner} AND appealed_at IS NULL
            AND decided_at > ${now - Duration.toMillis(APPEAL_WITHIN)}`
          // The photo first. If the server stops in between, asking again does the rest.
          yield* sql`
            UPDATE photos SET state = 'asked', refused_at = NULL
            WHERE ${isMine(owner, id)} AND state = 'refused'
              AND decision_id IN (SELECT id FROM decisions WHERE ${isOpen})`.pipe(Effect.orDie)
          yield* sql`
            UPDATE decisions SET appealed_at = ${now}, known_at = COALESCE(known_at, ${now}),
              appeal_reason = 'other', appeal_note = ${note.trim()}
            WHERE ${isOpen} AND id IN (
              SELECT decision_id FROM photos WHERE ${isMine(owner, id)} AND state = 'asked')`.pipe(
            Effect.orDie,
          )
        }),
        decide: Effect.fn("Photos.decide")(function* (id, state, decision) {
          const now = yield* Clock.currentTimeMillis
          yield* sql`
            UPDATE photos SET ${stateIs(state, now, decision)} WHERE id = ${id}`.pipe(Effect.orDie)
        }),
        decideAgain: Effect.fn("Photos.decideAgain")(function* (decision, state) {
          const now = yield* Clock.currentTimeMillis
          const still = state === "refused" ? decision : null
          yield* sql`
            UPDATE photos SET ${stateIs(state, now, still)}
            WHERE decision_id = ${decision}`.pipe(Effect.orDie)
        }),
        open: Effect.fn("Photos.open")(function* (id, query) {
          const owner = yield* ownerFor(id, query)
          return owner === undefined ? null : yield* files.get(owner, id)
        }),
        openVideo: Effect.fn("Photos.openVideo")(function* (id, query) {
          const owner = yield* ownerFor(id, query)
          if (owner === undefined) return null
          const length = yield* lengthOf(id, query.get("for") ?? "")
          if (length === undefined) return null
          return {
            length,
            read: (first, last) =>
              readParts(VIDEO_PART, first, last, (part) => files.getVideoPart(owner, id, part)),
          }
        }),
      })
    }),
  )
}
