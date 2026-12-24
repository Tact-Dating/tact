import {
  type Account,
  AccountError,
  ADULT_AGE,
  ageOn,
  type FaceCheck,
  FaceCheckNeeded,
  type FaceCheckResult,
  type Language,
  type LoginProof,
  type Matching,
  type Me,
  type Person,
  type SignedIn,
  SignUpUnfinished,
  TERMS_VERSION,
  Unauthorized,
  type UserId,
} from "@tact/api"
import { Clock, Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { COUNTRY, dayInCountry } from "../country.ts"
import { Auth } from "./Auth.ts"
import { Logins } from "./Logins.ts"

const ProfileRow = Schema.Struct({
  birth_date: Schema.NullOr(Schema.String),
  name: Schema.NullOr(Schema.String),
  sex: Schema.NullOr(Schema.String),
  passed_at: Schema.NullOr(Schema.Int),
  asked_again_at: Schema.NullOr(Schema.Int),
})
const decodeProfiles = Schema.decodeUnknownEffect(Schema.Array(ProfileRow))

const nextStep = (profile: typeof ProfileRow.Type) => {
  if (profile.birth_date === null) return "birthDate"
  if (profile.name === null) return "name"
  if (profile.sex === null) return "matching"
  return null
}

const faceCheckOf = (profile: typeof ProfileRow.Type): FaceCheck => {
  const passedAt = profile.passed_at
  if (profile.asked_again_at !== null) return { state: "neededAgain", passedAt }
  return { state: passedAt === null ? "notDone" : "passed", passedAt }
}

/** Opening accounts, staying signed in, and the steps of sign-up. */
export class Accounts extends Context.Service<
  Accounts,
  {
    readonly signIn: (proof: LoginProof) => Effect.Effect<SignedIn, AccountError>
    readonly signOut: (token: string) => Effect.Effect<void>
    /** Turns the token a phone sends into the account it belongs to. */
    readonly verify: (token: string) => Effect.Effect<Account, Unauthorized>
    readonly setBirthDate: (me: Me, birthDate: string) => Effect.Effect<Me, AccountError>
    readonly setName: (me: Me, name: string) => Effect.Effect<Me>
    readonly setMatching: (me: Me, matching: Matching) => Effect.Effect<Me>
    readonly passFaceCheck: (me: Me, result: FaceCheckResult) => Effect.Effect<Me>
    /** For moderators. Until the person passes again, they are hidden and can't chat. */
    readonly askForFaceCheck: (id: UserId) => Effect.Effect<Me>
  }
>()("@tact/server/Accounts") {
  static readonly layer = Layer.effect(
    Accounts,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const auth = yield* Auth
      const logins = yield* Logins

      const profileOf = (id: UserId) =>
        sql`
          SELECT birth_date, name, sex, passed_at, asked_again_at
          FROM profiles LEFT JOIN face_checks USING (user_id)
          WHERE user_id = ${id}`.pipe(
          Effect.flatMap(decodeProfiles),
          Effect.map(([profile]) => profile),
          Effect.orDie,
        )

      const read = Effect.fnUntraced(function* (id: UserId) {
        const profile = yield* profileOf(id)
        if (profile === undefined) return yield* Effect.die("An account without a profile")
        return {
          id,
          name: profile.name,
          next: nextStep(profile),
          faceCheck: faceCheckOf(profile),
        } satisfies Me
      })

      const agreeTo = Effect.fnUntraced(function* (
        id: UserId,
        about: string,
        version: number,
        language: Language | null,
      ) {
        const now = yield* Clock.currentTimeMillis
        yield* sql`
          INSERT INTO consents (user_id, about, version, language, given_at)
          SELECT ${id}, ${about}, ${version}, ${language}, ${now} WHERE NOT EXISTS (
            SELECT 1 FROM consents WHERE user_id = ${id} AND about = ${about}
              AND version = ${version} AND withdrawn_at IS NULL)`.pipe(Effect.orDie)
      })

      const forget = Effect.fnUntraced(function* (id: UserId) {
        yield* sql`DELETE FROM consents WHERE user_id = ${id}`.pipe(Effect.orDie)
        yield* auth.deleteUser(id)
      })

      const create = Effect.fnUntraced(function* () {
        const id = yield* auth.createUser
        const now = yield* Clock.currentTimeMillis
        yield* sql`
          INSERT INTO profiles (user_id, country, created_at)
          VALUES (${id}, ${COUNTRY}, ${now})`.pipe(Effect.orDie)
        // The sign-in screen says that going on means agreeing to them.
        yield* agreeTo(id, "terms", TERMS_VERSION, null)
        return id
      })

      const signIn = Effect.fn("Accounts.signIn")(function* (proof: LoginProof) {
        const login = yield* logins.prove(proof)
        let id = yield* logins.ownerOf(login)
        if (id === undefined) {
          yield* logins.checkFree(login)
          const created = yield* create()
          // The login comes last: until then nobody can reach the new account.
          if (yield* logins.add(created, login)) id = created
          else {
            // A second tap opened the account in the same moment.
            yield* forget(created)
            id = yield* logins.ownerOf(login)
            if (id === undefined) return yield* Effect.die("A login that is taken by nobody")
          }
        }
        return { token: yield* auth.openSession(id), me: yield* read(id) }
      })

      const setBirthDate = Effect.fn("Accounts.setBirthDate")(function* (
        me: Me,
        birthDate: string,
      ) {
        const today = dayInCountry(yield* Clock.currentTimeMillis)
        // Only a first date can end here. Later ones change nothing at all.
        if (me.next === "birthDate" && ageOn(today, birthDate) < ADULT_AGE) {
          yield* forget(me.id)
          return yield* new AccountError({ reason: "tooYoung", retryAfter: null })
        }
        yield* sql`
          UPDATE profiles SET birth_date = ${birthDate}
          WHERE user_id = ${me.id} AND birth_date IS NULL`.pipe(Effect.orDie)
        return yield* read(me.id)
      })

      return Accounts.of({
        signIn,
        signOut: auth.closeSession,
        verify: Effect.fn("Accounts.verify")(function* (token) {
          const session = yield* auth.readSession(token)
          if (session === null) return yield* new Unauthorized()
          return { me: yield* read(session.userId), sessionId: session.id }
        }),
        setBirthDate,
        setName: Effect.fn("Accounts.setName")(function* (me, name) {
          yield* sql`UPDATE profiles SET name = ${name} WHERE user_id = ${me.id}`.pipe(Effect.orDie)
          return yield* read(me.id)
        }),
        setMatching: Effect.fn("Accounts.setMatching")(function* (me, matching) {
          // The proof comes first, so the answers are never here without it.
          yield* agreeTo(me.id, "matching", matching.consent.version, matching.consent.language)
          yield* sql`
            UPDATE profiles SET sex = ${matching.sex},
              wants_to_meet = ${JSON.stringify(matching.wantsToMeet)}
            WHERE user_id = ${me.id}`.pipe(Effect.orDie)
          return yield* read(me.id)
        }),
        passFaceCheck: Effect.fn("Accounts.passFaceCheck")(function* (me, result) {
          const now = yield* Clock.currentTimeMillis
          yield* sql`
            INSERT INTO face_checks (user_id, passed_at, passed_with)
            VALUES (${me.id}, ${now}, ${result._tag})
            ON CONFLICT (user_id) DO UPDATE SET passed_at = excluded.passed_at,
              passed_with = excluded.passed_with, asked_again_at = NULL`.pipe(Effect.orDie)
          return yield* read(me.id)
        }),
        askForFaceCheck: Effect.fn("Accounts.askForFaceCheck")(function* (id) {
          const now = yield* Clock.currentTimeMillis
          yield* sql`
            INSERT INTO face_checks (user_id, asked_again_at) VALUES (${id}, ${now})
            ON CONFLICT (user_id) DO UPDATE SET asked_again_at = excluded.asked_again_at`.pipe(
            Effect.orDie,
          )
          return yield* read(id)
        }),
      })
    }),
  )
}

/** The person behind an account, once sign-up is finished. */
export const personOf = ({ me }: Account): Effect.Effect<Person, SignUpUnfinished> =>
  me.next === null && me.name !== null
    ? Effect.succeed({ id: me.id, name: me.name })
    : Effect.fail(new SignUpUnfinished())

/** The same, but only with a passed face check. For everything that others notice. */
export const checkedPersonOf = (account: Account) =>
  account.me.faceCheck.state === "passed"
    ? personOf(account)
    : Effect.andThen(personOf(account), Effect.fail(new FaceCheckNeeded()))
