import { MESSAGES_CHANNEL, type PushAddress, REMINDER } from "@tact/api"
import { Clock, Context, Effect, Layer, Option, Redacted, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { SqlClient } from "effect/sql"
import { type GoogleKey, googlePass, makePasses, type Passes, signed } from "../passes.ts"
import type { DateNews } from "./dateNews.ts"

/**
 * "gone" means that this phone will never be reached at this address again, and "off" that we
 * have no key for its service. Only "failed" is worth another try.
 */
export type PushResult = "sent" | "gone" | "off" | "failed"

/** Shows one line on a phone, through Apple or Google. They see the line, so it says little. */
export class PushService extends Context.Service<
  PushService,
  {
    readonly send: (
      to: Pick<PushAddress, "platform" | "token">,
      line: string,
      /** What the line is about, if it isn't a message. */
      date?: DateNews,
    ) => Effect.Effect<PushResult>
  }
>()("@tact/server/PushService") {
  /** Phones of a service without a key are told nothing. */
  static readonly layer = (keys: {
    readonly apple: Option.Option<AppleKey>
    readonly google: Option.Option<GoogleKey>
  }) =>
    Layer.effect(
      PushService,
      Effect.gen(function* () {
        const http = yield* HttpClient.HttpClient
        const passes = makePasses(yield* SqlClient.SqlClient)
        const nothing = () => Effect.succeed<PushResult>("off")
        const senders = {
          ios: Option.match(keys.apple, {
            onNone: () => nothing,
            onSome: (key) => toApple(key, http, passes),
          }),
          android: Option.match(keys.google, {
            onNone: () => nothing,
            onSome: (key) => toGoogle(key, http, passes),
          }),
        }
        return PushService.of({
          send: ({ platform, token }, line, date) =>
            senders[platform](token, line, date).pipe(
              Effect.timeout("10 seconds"),
              Effect.catchCause((cause) =>
                Effect.as(Effect.logError("A phone was not told", cause), "failed" as const),
              ),
            ),
        })
      }),
    )
}

/** From "Keys" in Apple's developer account. The key itself is the .p8 file. */
export interface AppleKey {
  readonly key: Redacted.Redacted<string>
  readonly keyId: string
  readonly teamId: string
  /** The bundle id of the app. */
  readonly topic: string
}

/**
 * Lets the app open the right chat after a tap. It says nothing about which one: both people
 * get a reminder, and Apple and Google could tell from it who meets whom.
 */
const forTheApp = (date?: DateNews) => (date?.kind === "reminder" ? { about: REMINDER } : {})

const APPLE = "https://api.push.apple.com"
/** For apps that Xcode put on a phone. */
const APPLE_SANDBOX = "https://api.sandbox.push.apple.com"
const readAppleProblem = HttpClientResponse.schemaBodyJson(Schema.Struct({ reason: Schema.String }))

/** https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns */
const toApple = (key: AppleKey, http: HttpClient.HttpClient, passes: Passes) => {
  const makePass = (now: number) =>
    signed(
      "ES256",
      Redacted.value(key.key),
      { kid: key.keyId },
      { iss: key.teamId, iat: Math.floor(now / 1000) },
    )
  const post = Effect.fnUntraced(function* (
    server: string,
    token: string,
    line: string,
    date?: DateNews,
  ) {
    const response = yield* HttpClientRequest.post(
      `${server}/3/device/${encodeURIComponent(token)}`,
    ).pipe(
      HttpClientRequest.bearerToken(yield* passes.get("apple", makePass)),
      HttpClientRequest.setHeaders({
        "apns-topic": key.topic,
        "apns-push-type": "alert",
        "apns-priority": "10",
        // A phone that was off until after the date shows nothing.
        ...(date && { "apns-expiration": String(Math.floor(date.startsAt / 1000)) }),
      }),
      HttpClientRequest.bodyJsonUnsafe({
        aps: { alert: { body: line }, sound: "default" },
        ...forTheApp(date),
      }),
      http.execute,
    )
    if (response.status === 200) return null
    return (yield* readAppleProblem(response)).reason
  })
  return Effect.fnUntraced(function* (token: string, line: string, date?: DateNews) {
    let problem = yield* post(APPLE, token, line, date)
    // Nothing in a token says which of the two it is from.
    if (problem === "BadDeviceToken") problem = yield* post(APPLE_SANDBOX, token, line, date)
    if (problem === null) return "sent" as const
    if (["BadDeviceToken", "Unregistered", "ExpiredToken"].includes(problem)) return "gone" as const
    if (problem === "ExpiredProviderToken") yield* passes.drop("apple")
    yield* Effect.logError(`Apple did not take a notification: ${problem}`)
    return "failed" as const
  })
}

const FOR_NOTIFICATIONS = "https://www.googleapis.com/auth/firebase.messaging"

/** https://firebase.google.com/docs/cloud-messaging/send/v1-api */
const toGoogle = (key: GoogleKey, http: HttpClient.HttpClient, passes: Passes) => {
  const makePass = googlePass(key, FOR_NOTIFICATIONS, http)
  return Effect.fnUntraced(function* (token: string, line: string, date?: DateNews) {
    const secondsLeft =
      date && Math.max(0, Math.floor((date.startsAt - (yield* Clock.currentTimeMillis)) / 1000))
    const response = yield* HttpClientRequest.post(
      `https://fcm.googleapis.com/v1/projects/${key.project_id}/messages:send`,
    ).pipe(
      HttpClientRequest.bearerToken(yield* passes.get("google", makePass)),
      HttpClientRequest.bodyJsonUnsafe({
        message: {
          token,
          notification: { title: line },
          android: {
            priority: "HIGH",
            notification: { channel_id: MESSAGES_CHANNEL },
            ...(secondsLeft !== undefined && { ttl: `${secondsLeft}s` }),
          },
          ...(date && { data: forTheApp(date) }),
        },
      }),
      http.execute,
    )
    if (response.status === 200) return "sent" as const
    const why = yield* response.text
    if (response.status === 404 && why.includes("UNREGISTERED")) return "gone" as const
    if (response.status === 401) yield* passes.drop("google")
    yield* Effect.logError(`Google did not take a notification: ${response.status}`)
    return "failed" as const
  })
}
