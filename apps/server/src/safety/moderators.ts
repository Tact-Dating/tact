import { Unauthorized } from "@tact/api"
import { CurrentModerator, ModeratorAuthentication } from "@tact/api/moderation"
import { Effect, Layer, Redacted, Schema } from "effect"
import { bearerToken } from "../Sessions.ts"

/** With so many random characters, nobody finds a key by trying. */
export const SHORTEST_KEY = 32

export interface Moderator {
  readonly name: string
  readonly key: string
}

export class BadModeratorKeys extends Schema.TaggedError<BadModeratorKeys>()("BadModeratorKeys", {
  message: Schema.String,
}) {}

/**
 * Reads "name:key, name:key". The names end up in the log. A mistake stops the deploy, and
 * the message never repeats a key.
 */
export const readModerators = Effect.fnUntraced(function* (text: Redacted.Redacted<string>) {
  const entries = Redacted.value(text)
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "")
  const all: Array<Moderator> = []
  for (const [at, entry] of entries.entries()) {
    const [name = "", key = "", ...rest] = entry.split(":").map((part) => part.trim())
    if (name === "" || key.length < SHORTEST_KEY || rest.length > 0) {
      return yield* new BadModeratorKeys({
        message: `Entry ${at + 1} of TACT_MODERATOR_KEYS must be a name, a colon and a key of ${SHORTEST_KEY} or more characters`,
      })
    }
    all.push({ name, key })
  }
  return all
})

const digest = (text: string) =>
  Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))).pipe(
    Effect.map((bytes) => new Uint8Array(bytes)),
  )

/** Takes the same time for every wrong key. */
const isSame = (a: Uint8Array, b: Uint8Array) =>
  a.reduce((difference, byte, at) => difference | (byte ^ (b[at] ?? 0)), 0) === 0

/** Lets in whoever has one of the keys. Without any keys, nobody. */
export const moderatorsLayer = (moderators: ReadonlyArray<Moderator>) =>
  Layer.succeed(
    ModeratorAuthentication,
    ModeratorAuthentication.of((effect, { headers }) =>
      Effect.gen(function* () {
        const given = yield* digest(bearerToken(headers))
        let found: Moderator | undefined
        for (const moderator of moderators) {
          if (isSame(given, yield* digest(moderator.key))) found = moderator
        }
        if (found === undefined) return yield* new Unauthorized()
        return yield* Effect.provideService(effect, CurrentModerator, { name: found.name })
      }),
    ),
  )
