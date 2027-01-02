import { type Language, type PhoneNumber, readPhoneNumber, UserId } from "@tact/api"
import type { DeletionAnswer, DeletionCode } from "@tact/api/moderation"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { SignInSettings } from "../accounts/Auth.ts"
import { deletionText } from "../accounts/deletionText.ts"
import { newCode } from "../accounts/newCode.ts"
import { Scrambler } from "../accounts/Scrambler.ts"
import { TextMessages } from "../accounts/TextMessages.ts"
import { isTestNumber, openingCode } from "../accounts/testNumbers.ts"
import { makeDeleteForGood } from "../deleteForGood.ts"
import { writeDownWith } from "./writeDown.ts"

/** People don't read their email every day. */
export const DELETION_CODE_WORKS_FOR = Duration.days(7)
const TRIES = 5
/** So that nobody gets many texts because a stranger keeps writing to us. */
export const NEXT_DELETION_CODE_AFTER = Duration.minutes(10)

const decodeOwners = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ userId: UserId })))
const decodeCodes = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ code: Schema.String })))

/** What they told us they sign in with. */
type Typed =
  | { readonly kind: "phone"; readonly login: PhoneNumber }
  | { readonly kind: "email"; readonly login: string }

const read = (typed: string): Typed | null => {
  if (typed.includes("@")) return { kind: "email", login: typed.trim().toLowerCase() }
  const phone = readPhoneNumber(typed)
  return phone === "foreign" || phone === "unfinished" ? null : { kind: "phone", login: phone }
}

/**
 * For people who ask by email to delete their account. Anyone can write from any address, so a
 * code goes to what the account signs in with, and only who sends it back is the owner.
 */
export class EmailedDeletions extends Context.Service<
  EmailedDeletions,
  {
    readonly sendCode: (
      by: string,
      typed: string,
      language: Language,
    ) => Effect.Effect<DeletionCode>
    /** With the right code, the account is gone at once, and nobody can get it back. */
    readonly deleteWith: (by: string, typed: string, code: string) => Effect.Effect<DeletionAnswer>
    readonly cleanUp: Effect.Effect<void>
  }
>()("@tact/server/EmailedDeletions") {
  static readonly layer = Layer.effect(
    EmailedDeletions,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const texts = yield* TextMessages
      const { scramble } = yield* Scrambler
      const { reviewer, testNumbers } = yield* SignInSettings
      const deleteForGood = yield* makeDeleteForGood
      const writeDown = writeDownWith(sql)

      const ownerOf = Effect.fnUntraced(function* ({ kind, login }: Typed) {
        // The store reviewers need their account.
        if (login === reviewer?.phone) return undefined
        const [owner] = yield* sql`
          SELECT "userId" FROM "account" WHERE ${
            kind === "email"
              ? sql`"emailHash" = ${yield* scramble("email", login)}`
              : sql`"providerId" = 'phone' AND "accountId" = ${login}`
          } ORDER BY "userId" LIMIT 1`.pipe(Effect.flatMap(decodeOwners))
        return owner?.userId
      })

      /** A code counts only for the login that it was sent to. */
      const scrambled = (owner: UserId, { login }: Typed, code: string) =>
        scramble("deletion", `${owner}:${login}:${code}`)

      const sendCode = Effect.fn("EmailedDeletions.sendCode")(function* (
        by: string,
        typed: string,
        language: Language,
      ) {
        const its = read(typed)
        if (its === null) return { result: "unreadable", code: null } as const
        const owner = yield* ownerOf(its)
        if (owner === undefined) return { result: "nobody", code: null } as const
        const isTest = its.kind === "phone" && testNumbers === true && isTestNumber(its.login)
        const code = isTest ? openingCode(its.login) : newCode()
        const now = yield* Clock.currentTimeMillis
        const stored = yield* sql`
          INSERT INTO deletion_codes (user_id, code, sent_at)
          VALUES (${owner}, ${yield* scrambled(owner, its, code)}, ${now})
          ON CONFLICT (user_id) DO UPDATE
            SET code = excluded.code, sent_at = excluded.sent_at, tries = 0
            WHERE sent_at <= ${now - Duration.toMillis(NEXT_DELETION_CODE_AFTER)}
          RETURNING user_id`
        if (stored.length === 0) return { result: "tooSoon", code: null } as const
        if (its.kind === "phone" && !isTest) {
          const sent = yield* texts.send(its.login, deletionText[language](code)).pipe(
            Effect.as(true),
            Effect.catchTag("TextNotSent", ({ why }) =>
              Effect.as(Effect.logError("A code to delete an account was not sent", why), false),
            ),
          )
          if (!sent) {
            yield* sql`DELETE FROM deletion_codes WHERE user_id = ${owner}`
            return { result: "notSent", code: null } as const
          }
        }
        yield* writeDown(by, "sentDeletionCode", owner, its.kind)
        // The moderator sends the one for a mailbox by hand, and never sees the one for a phone.
        return its.kind === "email"
          ? ({ result: "email", code } as const)
          : ({ result: "texted", code: null } as const)
      }, Effect.orDie)

      const deleteWith = Effect.fn("EmailedDeletions.deleteWith")(function* (
        by: string,
        typed: string,
        code: string,
      ) {
        const its = read(typed)
        const owner = its === null ? undefined : yield* ownerOf(its)
        if (its === null || owner === undefined) return "nobody"
        const now = yield* Clock.currentTimeMillis
        // The try is counted before it is compared.
        const [sent] = yield* sql`
          UPDATE deletion_codes SET tries = tries + 1
          WHERE user_id = ${owner} AND tries < ${TRIES}
            AND sent_at > ${now - Duration.toMillis(DELETION_CODE_WORKS_FOR)}
          RETURNING code`.pipe(Effect.flatMap(decodeCodes))
        if (sent === undefined) return "codeExpired"
        if (sent.code !== (yield* scrambled(owner, its, code))) return "wrongCode"
        // First, so that no account is ever deleted without a trace of who did it.
        yield* writeDown(by, "deletedAccount", owner, its.kind)
        yield* deleteForGood(owner)
        return "deleted"
      }, Effect.orDie)

      return EmailedDeletions.of({
        sendCode,
        deleteWith,
        cleanUp: Effect.gen(function* () {
          const before =
            (yield* Clock.currentTimeMillis) - Duration.toMillis(DELETION_CODE_WORKS_FOR)
          yield* sql`DELETE FROM deletion_codes WHERE sent_at <= ${before}`
        }).pipe(Effect.orDie, Effect.withSpan("EmailedDeletions.cleanUp")),
      })
    }),
  )
}
