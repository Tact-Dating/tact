import { MESSAGES_CHANNEL, type PushAddress, REMINDER } from "@tact/api"
import { Clock, Context, Duration, Effect, Layer, Option, Redacted, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { SqlClient } from "effect/sql"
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

/** The part we need of the JSON file that Firebase gives for a service account. */
export const GoogleKey = Schema.Struct({
  project_id: Schema.String,
  client_email: Schema.String,
  private_key: Schema.String,
})
export type GoogleKey = typeof GoogleKey.Type

/** Both services accept a pass for an hour. Apple refuses a new one within 20 minutes. */
const PASS_LASTS = Duration.toMillis(Duration.minutes(40))

const decodePasses = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ pass: Schema.String })),
)

/** Every chat runs on its own, so they share their passes through the database. */
const makePasses = (sql: SqlClient.SqlClient) => ({
  get: Effect.fnUntraced(function* <E>(
    service: string,
    make: (now: number) => Effect.Effect<string, E>,
  ) {
    const now = yield* Clock.currentTimeMillis
    const [known] = yield* sql`
      SELECT pass FROM push_passes WHERE service = ${service} AND made_at > ${now - PASS_LASTS}`.pipe(
      Effect.flatMap(decodePasses),
    )
    if (known !== undefined) return known.pass
    const pass = yield* make(now)
    yield* sql`INSERT OR REPLACE INTO push_passes (service, pass, made_at)
      VALUES (${service}, ${pass}, ${now})`
    return pass
  }),
  drop: (service: string) => sql`DELETE FROM push_passes WHERE service = ${service}`,
})
type Passes = ReturnType<typeof makePasses>

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "")

const encodePart = (value: unknown) => base64url(new TextEncoder().encode(JSON.stringify(value)))

const readKey = (pem: string) =>
  Uint8Array.from(atob(pem.replace(/-----[^-]+-----|\\n|\s/g, "")), (char) => char.charCodeAt(0))

const signings = {
  ES256: { name: "ECDSA", namedCurve: "P-256", hash: "SHA-256" },
  RS256: { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
} as const

const signed = (alg: keyof typeof signings, pem: string, header: object, claims: object) =>
  Effect.promise(async () => {
    const algorithm = signings[alg]
    const key = await crypto.subtle.importKey("pkcs8", readKey(pem), algorithm, false, ["sign"])
    const body = `${encodePart({ alg, typ: "JWT", ...header })}.${encodePart(claims)}`
    const signature = await crypto.subtle.sign(algorithm, key, new TextEncoder().encode(body))
    return `${body}.${base64url(new Uint8Array(signature))}`
  })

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

const readAccess = HttpClientResponse.schemaBodyJson(Schema.Struct({ access_token: Schema.String }))

/** https://firebase.google.com/docs/cloud-messaging/send/v1-api */
const toGoogle = (key: GoogleKey, http: HttpClient.HttpClient, passes: Passes) => {
  const makePass = Effect.fnUntraced(function* (now: number) {
    const audience = "https://oauth2.googleapis.com/token"
    const iat = Math.floor(now / 1000)
    const assertion = yield* signed(
      "RS256",
      key.private_key,
      {},
      {
        iss: key.client_email,
        scope: "https://www.googleapis.com/auth/firebase.messaging",
        aud: audience,
        iat,
        exp: iat + 3600,
      },
    )
    const response = yield* HttpClientRequest.post(audience).pipe(
      HttpClientRequest.bodyUrlParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
      http.execute,
      Effect.flatMap(HttpClientResponse.filterStatusOk),
    )
    return (yield* readAccess(response)).access_token
  })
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
