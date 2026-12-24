import type { PhoneNumber } from "@tact/api"
import { Context, Data, Effect, Layer, Option, type Redacted, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"

/** The text did not go out. `why` is for our logs and never holds the number. */
export class TextNotSent extends Data.TaggedError("TextNotSent")<{ readonly why: string }> {}

export class TextMessages extends Context.Service<
  TextMessages,
  { readonly send: (to: PhoneNumber, text: string) => Effect.Effect<void, TextNotSent> }
>()("@tact/server/TextMessages") {
  /** Without a sending service nobody can sign in with a phone number. */
  static readonly none = Layer.succeed(TextMessages, {
    send: () => Effect.fail(new TextNotSent({ why: "No SMSAPI token is set" })),
  })

  /** https://www.smsapi.pl/docs. It only delivers the text. The code is ours. */
  static readonly smsapi = (options: {
    readonly token: Redacted.Redacted<string>
    /** A sender name has to be approved by SMSAPI first. */
    readonly sender: Option.Option<string>
  }) =>
    Layer.effect(
      TextMessages,
      Effect.gen(function* () {
        const http = yield* HttpClient.HttpClient
        return TextMessages.of({
          send: (to, text) =>
            HttpClientRequest.post("https://api.smsapi.pl/sms.do").pipe(
              HttpClientRequest.bearerToken(options.token),
              HttpClientRequest.bodyUrlParams({
                to: to.slice(1),
                message: text,
                format: "json",
                encoding: "utf-8",
                ...Option.match(options.sender, {
                  onNone: () => ({}),
                  onSome: (from) => ({ from }),
                }),
              }),
              http.execute,
              Effect.flatMap(HttpClientResponse.schemaBodyJson(SmsapiAnswer)),
              Effect.timeout("10 seconds"),
              Effect.mapError((error) => new TextNotSent({ why: error._tag })),
              Effect.flatMap((answer) =>
                "error" in answer
                  ? Effect.fail(new TextNotSent({ why: `SMSAPI error ${answer.error}` }))
                  : Effect.void,
              ),
            ),
        })
      }),
    )
}

/** SMSAPI can answer 200 and still report an error in the body. */
const SmsapiAnswer = Schema.Union([
  Schema.Struct({ error: Schema.Union([Schema.Int, Schema.String]) }),
  Schema.Struct({ count: Schema.Int }),
])
