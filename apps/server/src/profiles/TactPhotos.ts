import * as Cloudflare from "@alchemy.run/cloudflare"
import { SqliteClient } from "@effect/sql-sqlite-do"
import type { PhotoId } from "@tact/api"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"

/**
 * The Durable Object that holds one person's pictures and video. They are here and not in
 * R2, because that needs a payment card, and three small photos and a short video fit well.
 */
export class TactPhotos extends Cloudflare.DurableObject<
  TactPhotos,
  {
    /** What is stored stays. False when that is something else than this. */
    readonly put: (id: PhotoId, jpeg: Uint8Array) => Effect.Effect<boolean>
    readonly get: (id: PhotoId) => Effect.Effect<Uint8Array | null>
    /** Like `put`. */
    readonly putVideoPart: (id: PhotoId, part: number, bytes: Uint8Array) => Effect.Effect<boolean>
    readonly getVideoPart: (id: PhotoId, part: number) => Effect.Effect<Uint8Array | null>
    /** With the last picture, everything stored here goes. */
    readonly remove: (ids: ReadonlyArray<PhotoId>) => Effect.Effect<void>
  }
>()("TactPhotos") {}

const Bytes = Schema.Union([Schema.instanceOf(ArrayBuffer), Schema.Uint8Array])
const decodeFiles = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ jpeg: Bytes })))
const decodeSame = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ same: Schema.BooleanFromBit })),
)
const decodeParts = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ bytes: Bytes })))

export const tactPhotos = TactPhotos.make(
  Effect.gen(function* () {
    const state = yield* Cloudflare.DurableObjectState

    return Effect.gen(function* () {
      const runtime = yield* Effect.context<RuntimeContext>()
      const services = yield* Layer.build(SqliteClient.layer({ storage: state.raw.storage }))
      const sql = Context.get(services, SqlClient.SqlClient)
      const wipe = state.storage.deleteAll().pipe(Effect.provideContext(runtime))
      const hasTable = (name: "files" | "video_parts") =>
        sql`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ${name}`.pipe(
          Effect.map((tables) => tables.length > 0),
        )

      return {
        put: (id: PhotoId, jpeg: Uint8Array) =>
          Effect.gen(function* () {
            yield* sql`CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, jpeg BLOB NOT NULL)`
            yield* sql`INSERT OR IGNORE INTO files (id, jpeg) VALUES (${id}, ${jpeg})`
            const [stored] = yield* sql`
              SELECT jpeg = ${jpeg} AS same FROM files WHERE id = ${id}`.pipe(
              Effect.flatMap(decodeSame),
            )
            return stored?.same === true
          }).pipe(Effect.orDie),

        get: (id: PhotoId) =>
          Effect.gen(function* () {
            if (!(yield* hasTable("files"))) return null
            const [file] = yield* sql`SELECT jpeg FROM files WHERE id = ${id}`.pipe(
              Effect.flatMap(decodeFiles),
            )
            return file === undefined ? null : new Uint8Array(file.jpeg)
          }).pipe(Effect.orDie),

        putVideoPart: (id: PhotoId, part: number, bytes: Uint8Array) =>
          Effect.gen(function* () {
            yield* sql`
              CREATE TABLE IF NOT EXISTS video_parts (
                id TEXT NOT NULL, part INTEGER NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY (id, part)
              )`
            yield* sql`
              INSERT OR IGNORE INTO video_parts (id, part, bytes) VALUES (${id}, ${part}, ${bytes})`
            const [stored] = yield* sql`
              SELECT bytes = ${bytes} AS same FROM video_parts
              WHERE id = ${id} AND part = ${part}`.pipe(Effect.flatMap(decodeSame))
            return stored?.same === true
          }).pipe(Effect.orDie),

        getVideoPart: (id: PhotoId, part: number) =>
          Effect.gen(function* () {
            if (!(yield* hasTable("video_parts"))) return null
            const [found] = yield* sql`
              SELECT bytes FROM video_parts WHERE id = ${id} AND part = ${part}`.pipe(
              Effect.flatMap(decodeParts),
            )
            return found === undefined ? null : new Uint8Array(found.bytes)
          }).pipe(Effect.orDie),

        remove: (ids: ReadonlyArray<PhotoId>) =>
          Effect.gen(function* () {
            let isEmpty = true
            for (const name of ["files", "video_parts"] as const) {
              if (!(yield* hasTable(name))) continue
              const table = sql(name)
              for (const id of ids) yield* sql`DELETE FROM ${table} WHERE id = ${id}`
              if ((yield* sql`SELECT 1 FROM ${table} LIMIT 1`).length > 0) isEmpty = false
            }
            if (isEmpty) yield* wipe
          }).pipe(Effect.orDie),
      }
    })
  }),
)
