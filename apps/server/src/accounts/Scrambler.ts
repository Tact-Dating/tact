import { Context, Effect, Layer, Redacted } from "effect"

const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("")

/**
 * Turns a phone number or a login into something we can compare but not read.
 * A plain hash would not do: every Polish number can be tried in minutes.
 */
export class Scrambler extends Context.Service<
  Scrambler,
  { readonly scramble: (what: string, text: string) => Effect.Effect<string> }
>()("@tact/server/Scrambler") {
  static readonly layer = (secret: Redacted.Redacted<string>) =>
    Layer.effect(
      Scrambler,
      Effect.gen(function* () {
        const key = yield* Effect.promise(() =>
          crypto.subtle.importKey(
            "raw",
            new TextEncoder().encode(`scramble:${Redacted.value(secret)}`),
            { name: "HMAC", hash: "SHA-256" },
            false,
            ["sign"],
          ),
        )
        return Scrambler.of({
          scramble: (what, text) =>
            Effect.promise(() =>
              crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${what}:${text}`)),
            ).pipe(Effect.map(hex)),
        })
      }),
    )
}
