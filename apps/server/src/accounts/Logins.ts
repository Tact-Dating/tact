import {
  AccountError,
  type AccountProblem,
  DecisionId,
  type Language,
  type Login,
  LoginKind,
  type LoginProof,
  type OwnProof,
  PhoneNumber,
  type PhoneProof,
  ReportReason,
  UserId,
} from "@tact/api"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { runAll } from "../runAll.ts"
import { Auth, SignInSettings } from "./Auth.ts"
import { emailLabel, phoneLabel } from "./labels.ts"
import { emailKey, type KnownLogin, loginKeys } from "./loginKeys.ts"
import { PhoneCodes } from "./PhoneCodes.ts"
import { Scrambler } from "./Scrambler.ts"
import { isTestNumber } from "./testNumbers.ts"

/** Agreed with Bohdan. Without it, disconnecting would be a way to a second profile. */
export const RELEASED_LOGIN_RESTS = Duration.days(30)

/** The privacy policy says so. */
const BAN_LASTS = Duration.days(3 * 365 + 1)

/** Long enough to enter a new number and wait for its code. */
const CONFIRMATION_LASTS = Duration.minutes(15)

/** A login that was just shown to belong to the person asking. */
export interface ProvenLogin {
  readonly kind: LoginKind
  readonly id: string
  readonly label: string
  readonly emailHash: string | null
}

const refuse = (reason: AccountProblem, retryAfter: number | null = null) =>
  Effect.fail(new AccountError({ reason, retryAfter }))

const LoginRow = Schema.Struct({
  kind: LoginKind,
  id: Schema.String,
  label: Schema.String,
  emailHash: Schema.NullOr(Schema.String),
})
const decodeLogins = Schema.decodeUnknownEffect(Schema.Array(LoginRow))
const decodeOwners = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ userId: UserId })))
const decodeUntil = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ until: Schema.Int })))

/** Without a decision when that is older than we keep them. */
const decodeBans = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ id: Schema.NullOr(DecisionId), rule: Schema.NullOr(ReportReason) })),
)

const KIND_ORDER = LoginKind.literals

interface Me {
  readonly userId: UserId
  readonly sessionId: string
}

/** The ways to sign in: whose they are, and the rules for changing them. */
export class Logins extends Context.Service<
  Logins,
  {
    readonly prove: (proof: LoginProof) => Effect.Effect<ProvenLogin, AccountError>
    readonly ownerOf: (login: ProvenLogin) => Effect.Effect<UserId | undefined>
    /** Fails when this login may not open a new account. */
    readonly checkFree: (login: ProvenLogin) => Effect.Effect<void, AccountError>
    /** False when someone else got this login in the same moment. */
    readonly add: (userId: UserId, login: ProvenLogin) => Effect.Effect<boolean>

    /** For an account without a number. The code of a number that is taken works once more. */
    readonly addPhone: (userId: UserId, proof: PhoneProof) => Effect.Effect<void, AccountError>
    /** Whatever the other account has of the same kind stays there. */
    readonly moveAll: (from: UserId, to: UserId) => Effect.Effect<void>

    readonly list: (userId: UserId) => Effect.Effect<ReadonlyArray<Login>>
    readonly sendOwnCode: (
      userId: UserId,
      language: Language,
      address: string | undefined,
    ) => Effect.Effect<void, AccountError>
    readonly confirm: (me: Me, proof: OwnProof) => Effect.Effect<void, AccountError>
    readonly connect: (me: Me, proof: LoginProof) => Effect.Effect<void, AccountError>
    readonly disconnect: (me: Me, kind: LoginKind) => Effect.Effect<void, AccountError>
    /** For an account that is about to be deleted: none of its logins opens a new one. */
    readonly restAll: (userId: UserId) => Effect.Effect<void>
    /**
     * For an account that a moderator closes: none of its logins opens another one, and
     * neither do those it had before that still rest. After a deletion these are left, and those
     * with the copy of the profile.
     */
    readonly ban: (userId: UserId) => Effect.Effect<void>
    readonly unban: (userId: UserId) => Effect.Effect<void>
    /**
     * Whose phone number or email address this is, for a legal request. Also of deleted accounts,
     * for as long as their logins rest or are banned, or there is a copy of the profile.
     */
    readonly peopleWith: (phoneOrEmail: string) => Effect.Effect<ReadonlyArray<UserId>>
    /** Forgets the logins that have rested, or were banned, long enough. */
    readonly cleanUp: Effect.Effect<void>
  }
>()("@tact/server/Logins") {
  static readonly layer = Layer.effect(
    Logins,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const auth = yield* Auth
      const codes = yield* PhoneCodes
      const { reviewer, testNumbers } = yield* SignInSettings
      const scrambler = yield* Scrambler
      const { scramble } = scrambler

      const prove = Effect.fn("Logins.prove")(function* (proof: LoginProof) {
        if (proof._tag === "Phone") {
          yield* codes.check(proof.phone, proof.code)
          const label = phoneLabel(proof.phone)
          return { kind: "phone" as const, id: proof.phone, label, emailHash: null }
        }
        const login = yield* auth.readProof(proof)
        if (login === "unavailable") return yield* refuse("unavailable")
        if (login === null) return yield* refuse("notVerified")
        return {
          kind: proof.provider,
          id: login.id,
          label: emailLabel(login.email),
          emailHash: login.email === null ? null : yield* scramble("email", login.email),
        }
      })

      const ownerOf = (login: ProvenLogin) =>
        sql`SELECT "userId" FROM "account"
            WHERE "providerId" = ${login.kind} AND "accountId" = ${login.id}`.pipe(
          Effect.flatMap(decodeOwners),
          Effect.map(([owner]) => owner?.userId),
          Effect.orDie,
        )

      const loginsOf = (userId: UserId) =>
        sql`SELECT "providerId" AS kind, "accountId" AS id, "label", "emailHash" FROM "account"
            WHERE "userId" = ${userId}`.pipe(
          Effect.flatMap(decodeLogins),
          Effect.map((logins) =>
            logins.toSorted((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)),
          ),
          Effect.orDie,
        )

      const keysOf = (login: KnownLogin) => loginKeys(scrambler, login)

      /** A disconnected login rests for everyone but the person it came from. */
      const checkRested = Effect.fnUntraced(function* (login: ProvenLogin, userId: UserId | null) {
        // There are only a few, so testers and store reviewers can use one again after
        // deleting its account.
        if (login.kind === "phone") {
          if (login.id === reviewer?.phone) return
          if (testNumbers && isTestNumber(PhoneNumber.make(login.id))) return
        }
        const now = yield* Clock.currentTimeMillis
        const [rest] = yield* sql`
          SELECT until FROM released_logins
          WHERE login IN ${sql.in(yield* keysOf(login))}
            AND until > ${now} AND user_id <> ${userId ?? ""}
          ORDER BY until DESC LIMIT 1`.pipe(Effect.flatMap(decodeUntil), Effect.orDie)
        if (rest !== undefined) return yield* refuse("resting", rest.until - now)
      })

      /** A login of a closed account opens no other one, and can't be added to one. */
      const checkNotBanned = Effect.fnUntraced(function* (login: ProvenLogin) {
        if (testNumbers && login.kind === "phone" && isTestNumber(PhoneNumber.make(login.id)))
          return
        const now = yield* Clock.currentTimeMillis
        const [banned] = yield* sql`
          SELECT decisions.id, rule FROM banned_logins
          LEFT JOIN decisions ON about_id = user_id AND measure = 'closed' AND reversed IS NOT 1
          WHERE login IN ${sql.in(yield* keysOf(login))} AND until > ${now}
          ORDER BY decided_at DESC LIMIT 1`.pipe(Effect.flatMap(decodeBans), Effect.orDie)
        if (banned === undefined) return
        // Whoever had deleted the account learns of the decision here, and can appeal from now on.
        yield* sql`
          UPDATE decisions SET read_at = ${now} WHERE id = ${banned.id} AND read_at IS NULL
            AND NOT EXISTS (SELECT 1 FROM "user" WHERE "id" = about_id)`.pipe(Effect.orDie)
        return yield* new AccountError({
          reason: "banned",
          retryAfter: null,
          ...(banned.rule && { rule: banned.rule }),
        })
      })

      const checkFree = Effect.fn("Logins.checkFree")(function* (login: ProvenLogin) {
        yield* checkNotBanned(login)
        yield* checkRested(login, null)
        if (login.emailHash === null) return
        const sameEmail = yield* sql`
          SELECT 1 FROM "account" WHERE "emailHash" = ${login.emailHash}
            AND NOT ("providerId" = ${login.kind} AND "accountId" = ${login.id}) LIMIT 1`.pipe(
          Effect.orDie,
        )
        if (sameEmail.length > 0) return yield* refuse("otherWay")
      })

      const add = Effect.fn("Logins.add")(function* (userId: UserId, login: ProvenLogin) {
        const now = new Date(yield* Clock.currentTimeMillis).toISOString()
        const added = yield* sql`
          INSERT INTO "account"
            ("id", "accountId", "providerId", "userId", "createdAt", "updatedAt", "label", "emailHash")
          VALUES (${crypto.randomUUID()}, ${login.id}, ${login.kind}, ${userId}, ${now}, ${now},
            ${login.label}, ${login.emailHash})
          ON CONFLICT DO NOTHING RETURNING 1 AS added`.pipe(Effect.orDie)
        return added.length > 0
      })

      const rest = Effect.fnUntraced(function* (userId: UserId, login: string) {
        const now = yield* Clock.currentTimeMillis
        const until = now + Duration.toMillis(RELEASED_LOGIN_RESTS)
        yield* sql`
          INSERT INTO released_logins (login, user_id, until)
          VALUES (${login}, ${userId}, ${until})
          ON CONFLICT (login) DO UPDATE SET user_id = excluded.user_id, until = excluded.until`
      }, Effect.orDie)
      const release = Effect.fnUntraced(function* (userId: UserId, login: KnownLogin) {
        for (const key of yield* keysOf(login)) yield* rest(userId, key)
      })

      const peopleWith = Effect.fn("Logins.peopleWith")(function* (phoneOrEmail: string) {
        const typed = phoneOrEmail.trim().toLowerCase()
        const isEmail = typed.includes("@")
        const phone = typed.replaceAll(/[\s()-]/g, "")
        const emailHash = yield* scramble("email", typed)
        const [key = ""] = isEmail
          ? [emailKey(emailHash)]
          : yield* keysOf({ kind: "phone", id: phone, emailHash: null })
        const now = yield* Clock.currentTimeMillis
        const found = yield* sql`
          SELECT "userId" FROM "account" WHERE ${
            isEmail
              ? sql`"emailHash" = ${emailHash}`
              : sql`"providerId" = 'phone' AND "accountId" = ${phone}`
          }
          UNION SELECT user_id FROM released_logins WHERE login = ${key} AND until > ${now}
          UNION SELECT user_id FROM banned_logins WHERE login = ${key} AND until > ${now}
          UNION SELECT user_id FROM profile_copies
            WHERE ${key} IN (SELECT value FROM json_each(logins))`.pipe(
          Effect.flatMap(decodeOwners),
          Effect.orDie,
        )
        return found.map(({ userId }) => userId)
      })

      const restAll = Effect.fn("Logins.restAll")(function* (userId: UserId) {
        for (const login of yield* loginsOf(userId)) {
          yield* release(userId, login)
        }
      })

      const ban = Effect.fn("Logins.ban")(function* (userId: UserId) {
        const now = yield* Clock.currentTimeMillis
        const until = now + Duration.toMillis(BAN_LASTS)
        // They are scrambled in the same way.
        yield* sql`
          INSERT INTO banned_logins (login, user_id, until)
          SELECT login, user_id, ${until} FROM released_logins
          WHERE user_id = ${userId} AND until > ${now}
          UNION SELECT value, user_id, ${until} FROM profile_copies, json_each(logins)
          WHERE user_id = ${userId}
          ON CONFLICT (login, user_id) DO NOTHING`.pipe(Effect.orDie)
        for (const login of yield* loginsOf(userId)) {
          for (const key of yield* keysOf(login)) {
            yield* sql`
              INSERT INTO banned_logins (login, user_id, until) VALUES (${key}, ${userId}, ${until})
              ON CONFLICT (login, user_id) DO NOTHING`.pipe(Effect.orDie)
          }
        }
      })

      const cleanUp = Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis
        yield* runAll([
          sql`DELETE FROM released_logins WHERE until <= ${now}`,
          sql`DELETE FROM banned_logins WHERE until <= ${now}`,
        ])
      })

      const endRest = (login: KnownLogin) =>
        keysOf(login).pipe(
          Effect.flatMap((keys) => sql`DELETE FROM released_logins WHERE login IN ${sql.in(keys)}`),
          Effect.orDie,
        )

      /** Fails without a fresh confirmation that used another login than `except`. */
      const checkConfirmed = Effect.fnUntraced(function* (me: Me, except: LoginKind | null) {
        const now = yield* Clock.currentTimeMillis
        const confirmed = yield* sql`
          SELECT 1 FROM confirmations WHERE session_id = ${me.sessionId}
            AND expires_at > ${now} AND confirmed_with <> ${except ?? ""}`.pipe(Effect.orDie)
        if (confirmed.length === 0) return yield* refuse("confirmFirst")
      })
      const useConfirmation = (me: Me) =>
        sql`DELETE FROM confirmations WHERE session_id = ${me.sessionId}`.pipe(Effect.orDie)

      const ownPhone = Effect.fnUntraced(function* (userId: UserId) {
        const phone = (yield* loginsOf(userId)).find((login) => login.kind === "phone")
        return phone === undefined ? yield* refuse("notVerified") : PhoneNumber.make(phone.id)
      })

      const confirm = Effect.fn("Logins.confirm")(function* (me: Me, proof: OwnProof) {
        const login = yield* prove(
          proof._tag === "OwnPhone"
            ? { _tag: "Phone", phone: yield* ownPhone(me.userId), code: proof.code }
            : proof,
        )
        if ((yield* ownerOf(login)) !== me.userId) return yield* refuse("notVerified")
        const expires = (yield* Clock.currentTimeMillis) + Duration.toMillis(CONFIRMATION_LASTS)
        yield* sql`
          INSERT INTO confirmations (session_id, confirmed_with, expires_at)
          VALUES (${me.sessionId}, ${login.kind}, ${expires})
          ON CONFLICT (session_id) DO UPDATE
            SET confirmed_with = excluded.confirmed_with, expires_at = excluded.expires_at`.pipe(
          Effect.orDie,
        )
      })

      const addPhone = Effect.fn("Logins.addPhone")(function* (userId: UserId, proof: PhoneProof) {
        const login = yield* prove(proof)
        const taken = Effect.andThen(codes.allowAgain(proof.phone), refuse("taken"))
        // The reviewers' number belongs to their own account, also before that is made.
        if (login.id === reviewer?.phone) return yield* taken
        const owner = yield* ownerOf(login)
        if (owner === userId) return
        if (owner !== undefined) return yield* taken
        yield* checkNotBanned(login)
        yield* checkRested(login, userId)
        if (!(yield* add(userId, login))) return yield* taken
        yield* endRest(login)
      })

      const moveAll = Effect.fn("Logins.moveAll")(function* (from: UserId, to: UserId) {
        yield* sql`UPDATE OR IGNORE "account" SET "userId" = ${to} WHERE "userId" = ${from}`.pipe(
          Effect.orDie,
        )
      })

      const connect = Effect.fn("Logins.connect")(function* (me: Me, proof: LoginProof) {
        yield* checkConfirmed(me, null)
        // Proven first. Otherwise anyone could find out whether a number is on Tact.
        const login = yield* prove(proof)
        const owner = yield* ownerOf(login)
        if (owner !== undefined && owner !== me.userId) return yield* refuse("taken")
        if (owner === undefined) {
          yield* checkNotBanned(login)
          yield* checkRested(login, me.userId)
          const old = (yield* loginsOf(me.userId)).find((each) => each.kind === login.kind)
          if (old === undefined) {
            if (!(yield* add(me.userId, login))) return yield* refuse("taken")
          } else {
            yield* release(me.userId, old)
            const now = new Date(yield* Clock.currentTimeMillis).toISOString()
            // OR IGNORE: someone else can connect the same login in this moment.
            const replaced = yield* sql`
              UPDATE OR IGNORE "account" SET "accountId" = ${login.id}, "label" = ${login.label},
                "emailHash" = ${login.emailHash}, "updatedAt" = ${now}
              WHERE "userId" = ${me.userId} AND "providerId" = ${login.kind}
              RETURNING 1 AS replaced`.pipe(Effect.orDie)
            if (replaced.length === 0) {
              yield* endRest(old)
              return yield* refuse("taken")
            }
          }
          yield* endRest(login)
        }
        yield* useConfirmation(me)
      })

      const disconnect = Effect.fn("Logins.disconnect")(function* (me: Me, kind: LoginKind) {
        // Whoever has a number keeps one. It can only be replaced, with `connect`.
        if (kind === "phone") return yield* refuse("lastWay")
        // Confirming with a login that stays also shows that it still works.
        yield* checkConfirmed(me, kind)
        const login = (yield* loginsOf(me.userId)).find((each) => each.kind === kind)
        if (login !== undefined) {
          yield* release(me.userId, login)
          // One statement, so two at once can't remove the last two logins.
          const removed = yield* sql`
            DELETE FROM "account" WHERE "userId" = ${me.userId} AND "providerId" = ${kind}
              AND EXISTS (SELECT 1 FROM "account"
                WHERE "userId" = ${me.userId} AND "providerId" <> ${kind})
            RETURNING 1 AS removed`.pipe(Effect.orDie)
          if (removed.length === 0) {
            yield* endRest(login)
            return yield* refuse("lastWay")
          }
        }
        yield* useConfirmation(me)
      })

      return Logins.of({
        peopleWith,
        prove,
        ownerOf,
        checkFree,
        add,
        addPhone,
        moveAll,
        list: (userId) =>
          loginsOf(userId).pipe(
            Effect.map((logins) =>
              logins.map(({ kind, label }) => ({ kind, label: label || null })),
            ),
          ),
        sendOwnCode: (userId, language, address) =>
          Effect.flatMap(ownPhone(userId), (phone) => codes.send(phone, language, address)),
        confirm,
        connect,
        disconnect,
        restAll,
        ban,
        unban: Effect.fn("Logins.unban")(function* (userId) {
          yield* sql`DELETE FROM banned_logins WHERE user_id = ${userId}`.pipe(Effect.orDie)
        }),
        cleanUp,
      })
    }),
  )
}
