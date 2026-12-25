import { Clock, Effect, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { moreIf, runAll } from "../runAll.ts"
import { CopyFiles } from "./CopyFiles.ts"
import { type CopyKey, seal, unseal } from "./copyKeys.ts"

/** So many are deleted at once. */
const AT_ONCE = 200

const decodeRows = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ id: Schema.String, folder: Schema.String })),
)

/** The name of a day's folder, like "2027-03-25/". */
const dayOf = (at: number) => `${new Date(at).toISOString().slice(0, 10)}/`
const isDay = (folder: string) => /(^|\/)\d{4}-\d\d-\d\d\/$/.test(folder)

/**
 * What copies of chats and of profiles have in common: encrypted files in a folder of their own, a
 * row that says where they are and when they go, and holding one for a case. The table has the
 * columns folder, delete_at, held_at, held_by and held_because.
 */
export const copyShelf = Effect.fnUntraced(function* (options: {
  readonly keys: ReadonlyArray<CopyKey>
  readonly table: string
  /** The column that says what a copy is of. */
  readonly of: string
  /** The folder with all of them. It ends with a slash, or is empty. */
  readonly within: string
}) {
  const sql = yield* SqlClient.SqlClient
  const files = yield* CopyFiles
  const { keys, within } = options
  const [newestKey] = keys
  const table = sql(options.table)
  const of = sql(options.of)

  const put = Effect.fnUntraced(function* (name: string, bytes: Uint8Array<ArrayBuffer>) {
    if (newestKey === undefined) return yield* Effect.die("There is no key for copies")
    yield* files.put(name, yield* seal(newestKey, name, bytes))
  })
  const get = Effect.fnUntraced(function* (name: string) {
    const sealed = yield* files.get(name)
    return sealed && (yield* unseal(keys, name, sealed))
  })

  /** The files first, so that none is left without its row. */
  const removeOld = Effect.gen(function* () {
    const rows = yield* sql`
      SELECT ${of} AS id, folder FROM ${table}
      WHERE delete_at <= ${yield* Clock.currentTimeMillis} AND held_at IS NULL
      ORDER BY delete_at LIMIT ${AT_ONCE}`.pipe(Effect.flatMap(decodeRows))
    yield* runAll(
      rows.map(({ id, folder }) =>
        Effect.andThen(
          files.removeAll(folder),
          sql`DELETE FROM ${table} WHERE ${of} = ${id} AND held_at IS NULL`,
        ),
      ),
      { concurrency: 5 },
    )
    return moreIf(rows.length === AT_ONCE)
  })

  /**
   * After the database went back in time, files can be there that it doesn't know. The day in
   * their name says when to look.
   */
  const removeUnknown = Effect.gen(function* () {
    const today = `${within}${dayOf(yield* Clock.currentTimeMillis)}`
    const days = (yield* files.foldersIn(within)).filter((day) => isDay(day) && day < today)
    let isFull = false
    for (const day of days) {
      const known = yield* sql`
        SELECT ${of} AS id, folder FROM ${table}
        WHERE folder >= ${day} AND folder < ${`${day}~`}`.pipe(Effect.flatMap(decodeRows))
      const isKnown = new Set(known.map(({ folder }) => folder))
      const unknown = (yield* files.foldersIn(day)).filter((folder) => !isKnown.has(folder))
      yield* runAll(unknown.slice(0, AT_ONCE).map(files.removeAll), { concurrency: 5 })
      isFull ||= unknown.length > AT_ONCE
    }
    return moreIf(isFull)
  })

  return {
    /** False without a key. Then nothing is kept. */
    isOn: newestKey !== undefined,
    put,
    putText: (name: string, text: string) => put(name, new TextEncoder().encode(text)),
    get,
    getText: (name: string) =>
      Effect.map(get(name), (bytes) => bytes && new TextDecoder().decode(bytes)),
    list: files.list,
    /** Where a new copy goes. */
    folderFor: (id: string, deleteAt: number) => `${within}${dayOf(deleteAt)}${id}/`,
    folderOf: Effect.fnUntraced(function* (id: string) {
      const [row] = yield* sql`
        SELECT ${of} AS id, folder FROM ${table} WHERE ${of} = ${id}`.pipe(
        Effect.flatMap(decodeRows),
      )
      return row?.folder ?? null
    }, Effect.orDie),
    hold: Effect.fnUntraced(function* (id: string, by: string, because: string) {
      const now = yield* Clock.currentTimeMillis
      const held = yield* sql`
        UPDATE ${table} SET held_at = ${now}, held_by = ${by}, held_because = ${because}
        WHERE ${of} = ${id} RETURNING folder`
      return held.length > 0
    }, Effect.orDie),
    release: (id: string) =>
      sql`
        UPDATE ${table} SET held_at = NULL, held_by = NULL, held_because = NULL
        WHERE ${of} = ${id} RETURNING folder`.pipe(
        Effect.map((rows) => rows.length > 0),
        Effect.orDie,
      ),
    removeOld,
    removeUnknown,
  }
})
