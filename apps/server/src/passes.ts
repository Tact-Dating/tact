import { Clock, Duration, Effect, Schema } from "effect"
import { type HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import type { SqlClient } from "effect/sql"

/** The part we need of the JSON file that Google gives for a service account. */
export const GoogleKey = Schema.Struct({
  project_id: Schema.String,
  client_email: Schema.String,
  private_key: Schema.String,
})
export type GoogleKey = typeof GoogleKey.Type

/** Apple and Google accept a pass for an hour. Apple refuses a new one within 20 minutes. */
const PASS_LASTS = Duration.toMillis(Duration.minutes(40))

const decodePasses = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ pass: Schema.String })),
)

/** Every chat runs on its own, so they share their passes through the database. */
export const makePasses = (sql: SqlClient.SqlClient) => ({
  get: Effect.fnUntraced(function* <E>(
    /** Each kind of pass has its own name. */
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
export type Passes = ReturnType<typeof makePasses>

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

/** A JSON Web Token. */
export const signed = (alg: keyof typeof signings, pem: string, header: object, claims: object) =>
  Effect.promise(async () => {
    const algorithm = signings[alg]
    const key = await crypto.subtle.importKey("pkcs8", readKey(pem), algorithm, false, ["sign"])
    const body = `${encodePart({ alg, typ: "JWT", ...header })}.${encodePart(claims)}`
    const signature = await crypto.subtle.sign(algorithm, key, new TextEncoder().encode(body))
    return `${body}.${base64url(new Uint8Array(signature))}`
  })

const readAccess = HttpClientResponse.schemaBodyJson(Schema.Struct({ access_token: Schema.String }))

/** Makes passes for what Google calls a scope, in the name of a service account. */
export const googlePass = (
  key: Pick<GoogleKey, "client_email" | "private_key">,
  scope: string,
  http: HttpClient.HttpClient,
) =>
  Effect.fnUntraced(function* (now: number) {
    const audience = "https://oauth2.googleapis.com/token"
    const iat = Math.floor(now / 1000)
    const assertion = yield* signed(
      "RS256",
      key.private_key,
      {},
      { iss: key.client_email, scope, aud: audience, iat, exp: iat + 3600 },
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
