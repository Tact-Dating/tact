import type { ReadWriteBucketClient } from "@alchemy.run/cloudflare/R2"
import type { FoundPlace, PlaceSearch, UserId } from "@tact/api"
import { spotIn } from "@tact/api"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Context, Effect, Layer } from "effect"
import { CURRENT, type Current, findIn, type Range, type Read } from "./placeFile.ts"

/** Whoever has the answers. */
export class PlaceService extends Context.Service<
  PlaceService,
  {
    readonly find: (search: PlaceSearch) => Effect.Effect<ReadonlyArray<FoundPlace>, unknown>
  }
>()("@tact/server/PlaceService") {
  /**
   * Our own files, so nobody else learns what someone looks for. A GitHub workflow makes them, see
   * "The map" in the README. Call this once, so that it remembers where the pieces are. To keep the
   * places somewhere else, write another one of these: nothing else knows about the files.
   */
  static readonly inFiles = (bucket: ReadWriteBucketClient) => {
    let current: Current | null = null
    let known = new Map<string, unknown>()
    let until = 0
    return Layer.effect(
      PlaceService,
      Effect.gen(function* () {
        const runtime = yield* Effect.context<RuntimeContext>()
        const load = Effect.fnUntraced(function* (key: string, range?: Range) {
          const part = range && { offset: range[0], length: range[1] }
          const found = yield* bucket.get(key, part ? { range: part } : {})
          if (found === null) return yield* Effect.fail(new Error(`There is no ${key}`))
          const bytes = new Uint8Array(yield* found.arrayBuffer())
          // We wrote it ourselves, and checking it would take longer than reading it.
          return (yield* Effect.tryPromise(() => jsonIn(bytes))) as unknown
        })
        const find = Effect.fnUntraced(function* ({ text, near }: PlaceSearch) {
          if (current === null || until < Date.now() || known.size > MOST_REMEMBERED) {
            const next = (yield* load(CURRENT)) as Current
            if (next.folder !== current?.folder || known.size > MOST_REMEMBERED) known = new Map()
            current = next
            until = Date.now() + REMEMBERED
          }
          const { folder, files } = current
          const remembered = known
          const read: Read = async <A>(file: string, range: Range, keep: boolean) => {
            // Nobody lives there.
            if (!files.includes(file)) return null
            const key = `${file} ${range[0]}`
            if (remembered.has(key)) return remembered.get(key) as A
            const part = await Effect.runPromise(
              load(`${folder}/${file}`, range).pipe(Effect.provideContext(runtime)),
            )
            if (keep) remembered.set(key, part)
            return part as A
          }
          return yield* Effect.tryPromise(() => findIn(read, text, spotIn(near)))
        })
        return PlaceService.of({
          find: (search) =>
            find(search).pipe(Effect.timeout("5 seconds"), Effect.provideContext(runtime)),
        })
      }),
    )
  }
}

/** Only the beginning of a file isn't compressed. */
const jsonIn = (bytes: Uint8Array<ArrayBuffer>) => {
  const isPacked = bytes[0] === 0x1f && bytes[1] === 0x8b
  const { body } = new Response(bytes)
  if (!isPacked || body === null) return new Response(bytes).json()
  return new Response(body.pipeThrough(new DecompressionStream("gzip"))).json()
}

/** The older files stay for longer than this. */
const REMEMBERED = 10 * 60_000
/** Each is where the pieces of a patch or a file are, at most 100 KB. */
const MOST_REMEMBERED = 200

/** Finds places for the map. */
export class Places extends Context.Service<
  Places,
  {
    /** Null when it doesn't work or was asked too often. People can type then. */
    readonly find: (
      who: UserId,
      search: PlaceSearch,
    ) => Effect.Effect<ReadonlyArray<FoundPlace> | null>
  }
>()("@tact/server/Places") {
  static readonly layer = <E>(
    /** Counts one question. Above 0 it was one too many. */
    count: (who: UserId) => Effect.Effect<number, E, RuntimeContext>,
  ) =>
    Layer.effect(
      Places,
      Effect.gen(function* () {
        const service = yield* PlaceService
        const runtime = yield* Effect.context<RuntimeContext>()
        return Places.of({
          find: Effect.fnUntraced(
            function* (who, search) {
              const wait = yield* count(who).pipe(Effect.provideContext(runtime))
              return wait > 0 ? null : yield* service.find(search)
            },
            (work) =>
              Effect.catchCause(work, (cause) =>
                Effect.as(Effect.logError("The search for places failed", cause), null),
              ),
          ),
        })
      }),
    )
}
