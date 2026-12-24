import * as Cloudflare from "@alchemy.run/cloudflare"
import { SqliteClient } from "@effect/sql-sqlite-do"
import type { PhotoId } from "@tact/api"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"

/**
 * The Durable Object that holds one person's pictures. They are here and not in
 * R2, because that needs a payment card, and three small photos fit well.
 */
export class TactPhotos extends Cloudflare.DurableObject<
  TactPhotos,
  {
    readonly put: (id: PhotoId, jpeg: Uint8Array) => Effect.Effect<void>
    readonly get: (id: PhotoId) => Effect.Effect<Uint8Array | null>
    /** With the last picture, everything stored here goes. */
    readonly remove: (ids: ReadonlyArray<PhotoId>) => Effect.Effect<void>
  }
>()("TactPhotos") {}

const decodeFiles = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({ jpeg: Schema.Union([Schema.instanceOf(ArrayBuffer), Schema.Uint8Array]) }),
  ),
)

export const tactPhotos = TactPhotos.make(
  Effect.gen(function* () {
    const state = yield* Cloudflare.DurableObjectState

    return Effect.gen(function* () {
      const runtime = yield* Effect.context<RuntimeContext>()
      const services = yield* Layer.build(SqliteClient.layer({ storage: state.raw.storage }))
      const sql = Context.get(services, SqlClient.SqlClient)
      const wipe = state.storage.deleteAll().pipe(Effect.provideContext(runtime))
      const hasTable =
        sql`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'files'`.pipe(
          Effect.map((tables) => tables.length > 0),
        )

      return {
        put: (id: PhotoId, jpeg: Uint8Array) =>
          Effect.gen(function* () {
            yield* sql`CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, jpeg BLOB NOT NULL)`
            yield* sql`INSERT OR REPLACE INTO files (id, jpeg) VALUES (${id}, ${jpeg})`
          }).pipe(Effect.orDie),

        get: (id: PhotoId) =>
          Effect.gen(function* () {
            if (!(yield* hasTable)) return null
            const [file] = yield* sql`SELECT jpeg FROM files WHERE id = ${id}`.pipe(
              Effect.flatMap(decodeFiles),
            )
            return file === undefined ? null : new Uint8Array(file.jpeg)
          }).pipe(Effect.orDie),

        remove: (ids: ReadonlyArray<PhotoId>) =>
          Effect.gen(function* () {
            if (!(yield* hasTable)) return
            for (const id of ids) yield* sql`DELETE FROM files WHERE id = ${id}`
            const left = yield* sql`SELECT 1 FROM files LIMIT 1`
            if (left.length === 0) yield* wipe
          }).pipe(Effect.orDie),
      }
    })
  }),
)
