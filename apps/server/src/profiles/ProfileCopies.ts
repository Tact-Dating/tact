import { ageOn, Caption, LoginKind, PhotoId, UserId } from "@tact/api"
import { Clock, Context, Duration, Effect, Layer, Schema, Struct } from "effect"
import { SqlClient } from "effect/sql"
import { Scrambler } from "../accounts/Scrambler.ts"
import { COPIES_SINCE_CONSENT, COPIES_STAY } from "../chat/ChatCopies.ts"
import type { CopyKey } from "../chat/copyKeys.ts"
import { copyShelf } from "../chat/copyShelf.ts"
import { dayInCountry } from "../country.ts"
import { type More, runAll } from "../runAll.ts"
import { PhotoFiles, VIDEO_PART } from "./PhotoFiles.ts"

/** Nobody should wait longer than this for the end of their account. */
const COPY_WITHIN = Duration.seconds(20)

const KeptFile = Schema.Struct({
  id: PhotoId,
  /** Of a video. Null for a photo. */
  length: Schema.NullOr(Schema.Int),
  captions: Schema.Array(Caption),
})
const KeptLogin = Schema.Struct({
  kind: LoginKind,
  /** The phone number, or what Google or Apple call this person. */
  id: Schema.String,
  /** Partly hidden, like in the settings. */
  label: Schema.String,
})

/**
 * What others could see, and how the person signed in. Never what they like, who they want to meet,
 * where they were, or anything about the face check.
 */
const KeptProfile = Schema.Struct({
  name: Schema.String,
  age: Schema.Int,
  line: Schema.String,
  logins: Schema.Array(KeptLogin),
  /** The photos in their order, then the video. */
  files: Schema.Array(KeptFile),
  deletedAt: Schema.Int,
})
export type KeptProfile = typeof KeptProfile.Type
const ProfileJson = Schema.fromJsonString(KeptProfile)

const decodeProfiles = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      name: Schema.String,
      birth_date: Schema.String,
      line: Schema.String,
      withdrawn_at: Schema.NullOr(Schema.Int),
    }),
  ),
)
const decodeLogins = Schema.decodeUnknownEffect(Schema.Array(KeptLogin))
const decodeFiles = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      ...KeptFile.fields,
      captions: Schema.fromJsonString(KeptFile.fields.captions),
    }),
  ),
)
const decodeIds = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ user_id: UserId })))

const aboutIn = (folder: string) => `${folder}about`
/** A photo is one part, and a video is as many as it has in PhotoFiles. */
const partIn = (folder: string, id: PhotoId, part: number) =>
  `${folder}files/${id}/${`${part}`.padStart(3, "0")}`

/**
 * Locked copies of the profiles of deleted accounts, so that nobody gets rid of a report by leaving.
 * The rules are those of ChatCopies: they open for a report or a case, and whoever opens one has to
 * write that into `moderation_log`.
 */
export class ProfileCopies extends Context.Service<
  ProfileCopies,
  {
    /**
     * For an account that is about to be deleted. Does nothing for one that nobody ever saw, or
     * whose owner never agreed to the words about copies. If it fails, the account still goes.
     */
    readonly keep: (id: UserId) => Effect.Effect<void>
    /** Without the logins, because moderators never see those. */
    readonly open: (id: UserId) => Effect.Effect<Omit<KeptProfile, "logins"> | null>
    /** Only for an order of an authority, never for a report. */
    readonly loginsOf: (id: UserId) => Effect.Effect<KeptProfile["logins"] | null>
    readonly file: (id: UserId, file: PhotoId) => Effect.Effect<Uint8Array | null>
    /** The deleted accounts that had this login, like a phone number. */
    readonly withLogin: (kind: LoginKind, login: string) => Effect.Effect<ReadonlyArray<UserId>>
    /** Keeps a copy for as long as a case needs it. False when there is none. */
    readonly hold: (id: UserId, by: string, because: string) => Effect.Effect<boolean>
    /** From then on its normal time counts again, also when that is over already. */
    readonly release: (id: UserId) => Effect.Effect<boolean>
    readonly cleanUp: Effect.Effect<More>
  }
>()("@tact/server/ProfileCopies") {
  static readonly layer = (keys: ReadonlyArray<CopyKey>) =>
    Layer.effect(
      ProfileCopies,
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        const pictures = yield* PhotoFiles
        const { scramble } = yield* Scrambler
        const shelf = yield* copyShelf({
          keys,
          table: "profile_copies",
          of: "user_id",
          within: "profiles/",
        })

        const keyOf = (kind: LoginKind, id: string) => scramble("copied login", `${kind}:${id}`)

        const keep = Effect.fnUntraced(function* (id: UserId) {
          const now = yield* Clock.currentTimeMillis
          const [profile] = yield* sql`
            SELECT name, birth_date, line, withdrawn_at FROM profiles
            JOIN consents ON consents.user_id = profiles.user_id AND about = 'matching'
              AND version >= ${COPIES_SINCE_CONSENT}
            WHERE profiles.user_id = ${id} AND set_up_at IS NOT NULL AND demo = 0
            ORDER BY given_at DESC LIMIT 1`.pipe(Effect.flatMap(decodeProfiles))
          if (profile === undefined) return
          // Nobody has seen them since they withdrew the consent, so the time counts from there.
          const deleteAt = (profile.withdrawn_at ?? now) + Duration.toMillis(COPIES_STAY)
          if (deleteAt <= now) return

          const logins = yield* sql`
            SELECT "providerId" AS kind, "accountId" AS id, "label" FROM "account"
            WHERE "userId" = ${id}`.pipe(Effect.flatMap(decodeLogins))
          // The video comes last. While a new one is on its way, there are two.
          const files = yield* sql`
            SELECT id, length, COALESCE(captions, '[]') AS captions FROM photos
            WHERE user_id = ${id} AND state IN ('shown', 'blurred')
            ORDER BY kind = 'video', place, added_at`.pipe(Effect.flatMap(decodeFiles))

          // The row first. Files without one would stay until that day has passed.
          const folder = shelf.folderFor(id, deleteAt)
          const keys = yield* Effect.forEach(logins, (login) => keyOf(login.kind, login.id))
          yield* sql`
            INSERT INTO profile_copies (user_id, logins, folder, delete_at)
            VALUES (${id}, ${JSON.stringify(keys)}, ${folder}, ${deleteAt})
            ON CONFLICT (user_id) DO UPDATE SET logins = excluded.logins,
              folder = excluded.folder, delete_at = excluded.delete_at`
          const { name, line, birth_date: birthDate } = profile
          const age = ageOn(dayInCountry(now), birthDate)
          const about = { name, age, line, logins, files, deletedAt: now }
          yield* shelf.putText(aboutIn(folder), yield* Schema.encodeEffect(ProfileJson)(about))

          const parts = files.flatMap(({ id: file, length }) =>
            Array.from({ length: partsOf(length) }, (_, part) => ({ file, length, part })),
          )
          yield* runAll(
            parts.map(({ file, length, part }) =>
              Effect.gen(function* () {
                const bytes = yield* length === null
                  ? pictures.get(id, file)
                  : pictures.getVideoPart(id, file, part)
                if (bytes) yield* shelf.put(partIn(folder, file, part), new Uint8Array(bytes))
              }),
            ),
            { concurrency: 4 },
          )
        })

        const read = Effect.fnUntraced(function* (id: UserId) {
          const folder = yield* shelf.folderOf(id)
          const about = folder && (yield* shelf.getText(aboutIn(folder)))
          return about ? yield* Schema.decodeEffect(ProfileJson)(about) : null
        }, Effect.orDie)

        return ProfileCopies.of({
          keep: (id) =>
            shelf.isOn
              ? keep(id).pipe(
                  Effect.timeout(COPY_WITHIN),
                  Effect.catchCause((cause) =>
                    Effect.logError("The copy of a deleted profile is not complete", cause),
                  ),
                  Effect.withSpan("ProfileCopies.keep"),
                )
              : Effect.void,
          open: Effect.fn("ProfileCopies.open")(function* (id) {
            const kept = yield* read(id)
            return kept && Struct.omit(kept, ["logins"])
          }),
          loginsOf: Effect.fn("ProfileCopies.loginsOf")(function* (id) {
            return (yield* read(id))?.logins ?? null
          }),
          file: Effect.fn("ProfileCopies.file")(function* (id, file) {
            const folder = yield* shelf.folderOf(id)
            const kept = (yield* read(id))?.files.find((each) => each.id === file)
            if (folder === null || kept === undefined) return null
            const parts: Array<Uint8Array<ArrayBuffer>> = []
            for (let part = 0; part < partsOf(kept.length); part++) {
              const bytes = yield* shelf.get(partIn(folder, file, part))
              if (bytes === null) return null
              parts.push(bytes)
            }
            return new Uint8Array(yield* Effect.promise(() => new Blob(parts).arrayBuffer()))
          }),
          withLogin: Effect.fn("ProfileCopies.withLogin")(function* (kind, login) {
            const rows = yield* sql`
              SELECT user_id FROM profile_copies
              WHERE ${yield* keyOf(kind, login)} IN (SELECT value FROM json_each(logins))
              ORDER BY delete_at DESC`.pipe(Effect.flatMap(decodeIds))
            return rows.map((row) => row.user_id)
          }, Effect.orDie),
          hold: shelf.hold,
          release: shelf.release,
          // Also without a key, because what was kept has to go on time.
          cleanUp: runAll([shelf.removeOld, shelf.removeUnknown]).pipe(
            Effect.withSpan("ProfileCopies.cleanUp"),
          ),
        })
      }),
    )
}

const partsOf = (length: number | null) => (length === null ? 1 : Math.ceil(length / VIDEO_PART))
