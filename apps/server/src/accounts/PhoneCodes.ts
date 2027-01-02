import {
  AccountError,
  CODE_LENGTH,
  callingCodeOf,
  type Language,
  type PhoneNumber,
} from "@tact/api"
import { Clock, Context, Duration, Effect, Layer, Redacted, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { SignInSettings } from "./Auth.ts"
import { codeText } from "./codeText.ts"
import { networkOf } from "./network.ts"
import { Scrambler } from "./Scrambler.ts"
import { TextMessages } from "./TextMessages.ts"
import { checkTestCode, isTestNumber } from "./testNumbers.ts"

/**
 * Ours to change. A text costs 0.17 zł in Poland, 0.35 zł in the rest of the EU, and up to about
 * 1.70 zł outside it (Serbia, Bosnia, Russia), before tax. So a full day costs 195 zł at the very
 * most. Texts abroad have their own limit, so that fraud with them can't lock people in Poland out.
 */
export const CODE_LIMITS = [
  { each: "phone", codes: 1, within: Duration.minutes(1) },
  { each: "phone", codes: 5, within: Duration.days(1) },
  // Many people can share one address on mobile data.
  { each: "address", codes: 20, within: Duration.hours(1) },
  { each: "abroad", codes: 100, within: Duration.days(1) },
  { each: "everyone", codes: 250, within: Duration.days(1) },
] as const

/**
 * The reviewers' code is always the same, so this is what stops guessing: with five
 * tries for each, 150 a day out of a million.
 */
export const REVIEWER_LIMITS = [{ each: "phone", codes: 30, within: Duration.days(1) }] as const

const CODE_WORKS_FOR = Duration.minutes(5)
const TRIES = 5

/** The longest limit looks back this far. */
const KEEP_FOR = Duration.days(1)

const failure = (reason: AccountError["reason"], retryAfter: number | null = null) =>
  new AccountError({ reason, retryAfter })

const newCode = (): string => {
  // 4294000000 is the largest multiple of a million that fits. The rest would
  // make some codes likelier than others.
  const [random = 0] = crypto.getRandomValues(new Uint32Array(1))
  return random < 4_294_000_000
    ? String(random % 10 ** CODE_LENGTH).padStart(CODE_LENGTH, "0")
    : newCode()
}

const decodeSent = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ sent_at: Schema.Int })))
const decodeIds = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ id: Schema.Int })))
const decodeCodes = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ id: Schema.Int, code: Schema.String })),
)

/** Codes that show a phone number is someone's own. We make and check them. */
export class PhoneCodes extends Context.Service<
  PhoneCodes,
  {
    /** `address` is the internet address asking, if the server knows it. */
    readonly send: (
      phone: PhoneNumber,
      language: Language,
      address: string | undefined,
    ) => Effect.Effect<void, AccountError>
    /** Succeeds once for each code. */
    readonly check: (phone: PhoneNumber, code: string) => Effect.Effect<void, AccountError>
    /** Lets the code that was just checked work once more, for as long as it would have. */
    readonly allowAgain: (phone: PhoneNumber) => Effect.Effect<void>
    /** Deletes the codes that no limit counts anymore. */
    readonly cleanUp: Effect.Effect<void>
  }
>()("@tact/server/PhoneCodes") {
  static readonly layer = Layer.effect(
    PhoneCodes,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const texts = yield* TextMessages
      const { scramble } = yield* Scrambler
      const { reviewer, testNumbers } = yield* SignInSettings
      const isTest = (phone: PhoneNumber) => testNumbers === true && isTestNumber(phone)

      /** How long until `request` is within all limits. 0 means it is now. */
      const waitFor = Effect.fnUntraced(function* (request: {
        readonly id: number
        readonly phone: string
        readonly address: string | null
        readonly isAbroad: boolean
        readonly now: number
        readonly limits: typeof CODE_LIMITS | typeof REVIEWER_LIMITS
      }) {
        let wait = 0
        for (const { each, codes, within } of request.limits) {
          if (each === "address" && request.address === null) continue
          if (each === "abroad" && !request.isAbroad) continue
          const same = {
            phone: sql`phone = ${request.phone} AND`,
            address: sql`address = ${request.address} AND`,
            abroad: sql`is_abroad = 1 AND`,
            everyone: sql``,
          }[each]
          // The oldest earlier request that still counts when the limit is used up.
          const [oldest] = yield* sql`
            SELECT sent_at FROM phone_codes WHERE ${same} id < ${request.id}
            ORDER BY id DESC LIMIT 1 OFFSET ${codes - 1}`.pipe(Effect.flatMap(decodeSent))
          if (oldest === undefined) continue
          const left = oldest.sent_at + Duration.toMillis(within) - request.now
          if (left > 0 && each === "everyone") {
            yield* Effect.logError("The daily limit on texts is used up. Nobody gets a code.")
          }
          if (left > 0 && each === "abroad") {
            yield* Effect.logError("The daily limit on texts to other countries is used up.")
          }
          wait = Math.max(wait, left)
        }
        return wait
      })

      const send = Effect.fn("PhoneCodes.send")(
        function* (number: PhoneNumber, language: Language, from: string | undefined) {
          const now = yield* Clock.currentTimeMillis
          const phone = yield* scramble("phone", number)
          const fixedCode = number === reviewer?.phone ? Redacted.value(reviewer.code) : null
          const address = from === undefined ? null : yield* scramble("address", networkOf(from))
          const isAbroad = callingCodeOf(number) !== "+48"
          const code = fixedCode ?? newCode()
          // Counted first and checked after. The other way round, many requests at
          // the same moment would all find room.
          const [row] = yield* sql`
          INSERT INTO phone_codes (phone, address, sent_at, code, is_abroad)
          VALUES (${phone}, ${address}, ${now}, ${yield* scramble("code", phone + code)},
            ${isAbroad ? 1 : 0})
          RETURNING id`.pipe(Effect.flatMap(decodeIds))
          if (row === undefined) return yield* Effect.die("The code was not stored")
          const forget = sql`DELETE FROM phone_codes WHERE id = ${row.id}`

          const retryAfter = yield* waitFor({
            id: row.id,
            phone,
            address,
            isAbroad,
            now,
            limits: fixedCode === null ? CODE_LIMITS : REVIEWER_LIMITS,
          })
          if (retryAfter > 0) {
            yield* forget
            return yield* failure("tooManyCodes", retryAfter)
          }
          if (fixedCode !== null) return
          yield* texts
            .send(number, codeText[language](code))
            .pipe(
              Effect.catchTag("TextNotSent", ({ why }) =>
                Effect.logError("A code was not sent", why).pipe(
                  Effect.andThen(forget),
                  Effect.andThen(failure("unavailable")),
                ),
              ),
            )
        },
        Effect.catchTag(["SqlError", "SchemaError"], Effect.die),
      )

      const check = Effect.fn("PhoneCodes.check")(
        function* (number: PhoneNumber, code: string) {
          const now = yield* Clock.currentTimeMillis
          const phone = yield* scramble("phone", number)
          // Only the newest code counts. The try is counted before it is compared.
          const [sent] = yield* sql`
          UPDATE phone_codes SET tries = tries + 1
          WHERE id = (SELECT id FROM phone_codes WHERE phone = ${phone} ORDER BY id DESC LIMIT 1)
            AND tries < ${TRIES} AND used_at IS NULL
            AND sent_at > ${now - Duration.toMillis(CODE_WORKS_FOR)}
          RETURNING id, code`.pipe(Effect.flatMap(decodeCodes))
          if (sent === undefined) return yield* failure("codeExpired")
          if (sent.code !== (yield* scramble("code", phone + code))) {
            return yield* failure("wrongCode")
          }
          const used = yield* sql`
          UPDATE phone_codes SET used_at = ${now} WHERE id = ${sent.id} AND used_at IS NULL
          RETURNING id`
          if (used.length === 0) return yield* failure("codeExpired")
        },
        Effect.catchTag(["SqlError", "SchemaError"], Effect.die),
      )

      const allowAgain = Effect.fn("PhoneCodes.allowAgain")(function* (number: PhoneNumber) {
        const phone = yield* scramble("phone", number)
        yield* sql`
          UPDATE phone_codes SET used_at = NULL
          WHERE id = (SELECT id FROM phone_codes WHERE phone = ${phone} ORDER BY id DESC LIMIT 1)`
      }, Effect.orDie)

      const cleanUp = Effect.gen(function* () {
        const before = (yield* Clock.currentTimeMillis) - Duration.toMillis(KEEP_FOR)
        yield* sql`DELETE FROM phone_codes WHERE sent_at <= ${before}`
      }).pipe(Effect.orDie)

      return PhoneCodes.of({
        // Test numbers get no text, so nothing about them is stored or limited.
        send: (phone, language, address) =>
          isTest(phone) ? Effect.void : send(phone, language, address),
        check: (phone, code) => (isTest(phone) ? checkTestCode(phone, code) : check(phone, code)),
        allowAgain,
        cleanUp,
      })
    }),
  )
}
