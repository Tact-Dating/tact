import type { ReadWriteBucketClient } from "@alchemy.run/cloudflare/R2"
import type { FoundPlace, PlaceSearch, UserId } from "@tact/api"
import { spotIn } from "@tact/api"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Context, Effect, Layer } from "effect"
import { findIn, type Range, type Read } from "./placeFile.ts"

/** Whoever has the answers. */
export class PlaceService extends Context.Service<
  PlaceService,
  {
    readonly find: (search: PlaceSearch) => Effect.Effect<ReadonlyArray<FoundPlace>, unknown>
  }
>()("@tact/server/PlaceService") {
  /**
   * Our own files, so nobody else learns what someone looks for. A GitHub workflow makes them, see
   * "The map" in the README. Call this once, so that it remembers where the pieces are.
   */
  static readonly inFiles = (bucket: ReadWriteBucketClient) => {
    let known = new Map<string, unknown>()
    let until = 0
    return Layer.effect(
      PlaceService,
      Effect.gen(function* () {
        const runtime = yield* Effect.context<RuntimeContext>()
        const load = Effect.fnUntraced(function* (file: string, [at, size]: Range) {
          const found = yield* bucket.get(file, { range: { offset: at, length: size } })
          if (found === null) return null
          const bytes = new Uint8Array(yield* found.arrayBuffer())
          // We wrote it ourselves, and checking it would take longer than reading it.
          return (yield* Effect.tryPromise(() => jsonIn(bytes))) as unknown
        })
        const read: Read = async <A>(file: string, range: Range, keep: boolean) => {
          const key = `${file} ${range[0]}`
          if (known.has(key)) return known.get(key) as A | null
          const part = await Effect.runPromise(
            load(file, range).pipe(Effect.provideContext(runtime)),
          )
          if (keep) known.set(key, part)
          return part as A | null
        }
        const forget = () => {
          known = new Map()
          until = Date.now() + REMEMBERED
        }
        return PlaceService.of({
          find: ({ text, near }) =>
            Effect.suspend(() => {
              if (until < Date.now() || known.size > MOST_REMEMBERED) forget()
              return Effect.tryPromise(() => findIn(read, text, spotIn(near)))
            }).pipe(
              // The files were just replaced, and the pieces are somewhere else now.
              Effect.tapError(() => Effect.sync(forget)),
              Effect.retry({ times: 1 }),
              Effect.timeout("5 seconds"),
            ),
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
