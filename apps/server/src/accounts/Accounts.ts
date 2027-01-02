import {
  type Account,
  AccountClosed,
  AccountError,
  ADULT_AGE,
  ageOn,
  ConsentWithdrawn,
  DecisionId,
  type FaceCheck,
  FaceCheckNeeded,
  type FaceCheckResult,
  hasWithdrawn,
  isClosed,
  LATE_CANCELS_COUNT_FOR,
  type Language,
  type LoginProof,
  MATCHING_CONSENT,
  type Matching,
  type MatchingConsent,
  type Me,
  type Person,
  type PhoneProof,
  type SignedIn,
  SignUpUnfinished,
  TERMS_VERSION,
  Unauthorized,
  UserId,
  WITHDRAWN_ANSWERS_STAY,
} from "@tact/api"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { COUNTRY, dayInCountry } from "../country.ts"
import { newDecisionId } from "../region.ts"
import { type More, moreIf, runAll } from "../runAll.ts"
import { decisionsFrom } from "../safety/decisionRow.ts"
import { Auth, SignInSettings } from "./Auth.ts"
import { Logins } from "./Logins.ts"
import { PhoneCodes } from "./PhoneCodes.ts"
import { closesAccount, isTestNumber, openingCode } from "./testNumbers.ts"

/** How long we can show what someone agreed to after their account is gone. */
export const CONSENT_PROOF_STAYS = Duration.days(3 * 365 + 1)

const ProfileRow = Schema.Struct({
  birth_date: Schema.NullOr(Schema.String),
  name: Schema.NullOr(Schema.String),
  sex: Schema.NullOr(Schema.String),
  passed_at: Schema.NullOr(Schema.Int),
  asked_again_at: Schema.NullOr(Schema.Int),
  set_up_at: Schema.NullOr(Schema.Int),
  closed_by: Schema.NullOr(Schema.String),
  has_phone: Schema.Literals([0, 1]),
  version: Schema.NullOr(Schema.Int),
  given_at: Schema.NullOr(Schema.Int),
  withdrawn_at: Schema.NullOr(Schema.Int),
  quiet_until: Schema.NullOr(Schema.Int),
  late_cancels: Schema.Int,
})
const decodeProfiles = Schema.decodeUnknownEffect(Schema.Array(ProfileRow))

/** How long someone can take to finish signing up. */
const UNFINISHED_STAYS = Duration.days(30)
const UNFINISHED_AT_ONCE = 100

/** Stands where the name of a moderator would. */
const BY_TEST_CODE = "Test code"
const decodeDecisionIds = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ id: DecisionId })),
)

const decodeIds = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ id: UserId })))

const nextStep = (profile: typeof ProfileRow.Type) => {
  if (profile.birth_date === null) return "birthDate"
  if (profile.has_phone === 0) return "phone"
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
    /** Signs out every phone except the one with this session. */
    readonly signOutOthers: (account: Account) => Effect.Effect<void>
    /** Turns the token a phone sends into the account it belongs to. */
    readonly verify: (token: string) => Effect.Effect<Account, Unauthorized>
    /** The account as it is now. */
    readonly look: (id: UserId) => Effect.Effect<Me>
    readonly setBirthDate: (me: Me, birthDate: string) => Effect.Effect<Me, AccountError>
    /** Every account needs a number, so whoever came with Google or Apple adds it. */
    readonly setPhone: (me: Me, proof: PhoneProof) => Effect.Effect<Me, AccountError>
    /**
     * Signs in with a number that turned out to have an account already. The one that was
     * just begun goes, and the other one gets its login.
     */
    readonly switchAccount: (me: Me, proof: PhoneProof) => Effect.Effect<SignedIn, AccountError>
    readonly setName: (me: Me, name: string) => Effect.Effect<Me>
    readonly setMatching: (me: Me, matching: Matching) => Effect.Effect<Me>
    readonly passFaceCheck: (
      me: Me,
      result: FaceCheckResult,
      /** "AppAttest", or why nobody says that it was our app. */
      appProof?: string | null,
    ) => Effect.Effect<Me>
    /** For moderators. Until the person passes again, they are hidden and can't chat. */
    readonly askForFaceCheck: (id: UserId) => Effect.Effect<Me>
    /** For moderators, when asking was wrong. An earlier check counts again. */
    readonly takeBackFaceCheck: (id: UserId) => Effect.Effect<void>
    /**
     * For moderators. Nobody sees or reaches the person any more, and their logins open no
     * other account. Signing in shows only the decision. A closed account stays as it is.
     */
    readonly close: (id: UserId, decision: DecisionId) => Effect.Effect<void>
    /** Undoes it, if this decision was the reason. */
    readonly reopen: (id: UserId, decision: DecisionId) => Effect.Effect<void>
    readonly withdrawConsent: (me: Me) => Effect.Effect<Me>
    readonly agreeAgain: (me: Me, consent: MatchingConsent) => Effect.Effect<Me>
    /** Deletes the account at once. Its chats are not part of this. */
    readonly deleteAccount: (id: UserId) => Effect.Effect<void>
    /** Deletes what has been kept for as long as we promised, and no longer. */
    readonly cleanUp: Effect.Effect<More>
  }
>()("@tact/server/Accounts") {
  static readonly layer = Layer.effect(
    Accounts,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const auth = yield* Auth
      const logins = yield* Logins
      const codes = yield* PhoneCodes
      const { testNumbers, reviewer } = yield* SignInSettings

      const profileOf = Effect.fnUntraced(function* (id: UserId) {
        const now = yield* Clock.currentTimeMillis
        return yield* sql`
          SELECT birth_date, name, sex, version, given_at, withdrawn_at, passed_at, asked_again_at,
            set_up_at, closed_by, EXISTS (SELECT 1 FROM "account"
              WHERE "userId" = profiles.user_id AND "providerId" = 'phone') AS has_phone,
            (SELECT MAX(paused_until) FROM decisions
              WHERE about_id = profiles.user_id AND measure = 'noMessages'
                AND paused_until > ${now}) AS quiet_until,
            (SELECT COUNT(*) FROM late_cancels
              WHERE late_cancels.user_id = profiles.user_id AND decision_id IS NULL
                AND cancelled_at > ${now - Duration.toMillis(LATE_CANCELS_COUNT_FOR)}) AS late_cancels
          FROM profiles
          LEFT JOIN consents ON consents.user_id = profiles.user_id AND about = 'matching'
          LEFT JOIN face_checks ON face_checks.user_id = profiles.user_id
          WHERE profiles.user_id = ${id} ORDER BY given_at DESC LIMIT 1`.pipe(
          Effect.flatMap(decodeProfiles),
          Effect.map(([profile]) => profile),
          Effect.orDie,
        )
      })

      /** What a moderator decided, while it still limits what this person can do. */
      const decisionThatHolds = Effect.fnUntraced(function* (
        id: UserId,
        { closed_by: closedBy, asked_again_at: askedAt }: typeof ProfileRow.Type,
      ) {
        if (closedBy === null && askedAt === null) return null
        const which =
          closedBy === null
            ? sql`about_id = ${id} AND measure = 'faceCheck' AND reversed IS NOT 1`
            : sql`id = ${closedBy}`
        const [decision] = yield* decisionsFrom(
          sql`SELECT * FROM decisions WHERE ${which} ORDER BY decided_at DESC LIMIT 1`,
          yield* Clock.currentTimeMillis,
        )
        return decision ?? null
      })

      const read = Effect.fnUntraced(function* (id: UserId) {
        const profile = yield* profileOf(id)
        if (profile === undefined) return yield* Effect.die("An account without a profile")
        const { name, given_at: givenAt, withdrawn_at: withdrawnAt } = profile
        const isOld = (profile.version ?? 0) < MATCHING_CONSENT.version
        const consent = givenAt === null ? null : { givenAt, withdrawnAt, isOld }
        const faceCheck = faceCheckOf(profile)
        const hasProfile = profile.set_up_at !== null
        const decision = yield* decisionThatHolds(id, profile)
        const next = nextStep(profile)
        return {
          id,
          name,
          next,
          consent,
          faceCheck,
          hasProfile,
          decision,
          quietUntil: profile.quiet_until,
          lateCancels: profile.late_cancels,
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

      // One statement, so an account is never half deleted. The logins, sessions
      // and profile go with it.
      const deleteUser = (id: UserId) =>
        // The photos go with the user, so their pictures are noted first. See Photos.deleteFiles.
        sql`
          INSERT OR IGNORE INTO photo_files_to_delete (photo_id, user_id)
          SELECT id, user_id FROM photos WHERE user_id = ${id}`.pipe(
          // Others can report this person only while there is a copy of the profile.
          Effect.andThen(sql`
            DELETE FROM ended_chats WHERE other_id = ${id}
              AND NOT EXISTS (SELECT 1 FROM profile_copies WHERE user_id = ${id})`),
          Effect.andThen(sql`DELETE FROM "user" WHERE "id" = ${id}`),
          Effect.asVoid,
          Effect.orDie,
        )

      const deleteAccount = Effect.fn("Accounts.deleteAccount")(function* (id: UserId) {
        yield* logins.restAll(id)
        const until = (yield* Clock.currentTimeMillis) + Duration.toMillis(CONSENT_PROOF_STAYS)
        yield* sql`UPDATE consents SET keep_until = ${until} WHERE user_id = ${id}`.pipe(
          Effect.orDie,
        )
        yield* deleteUser(id)
      })

      /** Of one person, or of everyone. Someone who agreed again keeps their answers. */
      const deleteOldAnswers = Effect.fnUntraced(function* (who: UserId | "everyone") {
        const now = yield* Clock.currentTimeMillis
        const before = now - Duration.toMillis(WITHDRAWN_ANSWERS_STAY)
        yield* sql`
          UPDATE profiles SET sex = NULL, wants_to_meet = NULL, tastes = '[]'
          WHERE sex IS NOT NULL ${who === "everyone" ? sql`` : sql`AND user_id = ${who}`}
            AND NOT EXISTS (SELECT 1 FROM consents WHERE consents.user_id = profiles.user_id
              AND about = 'matching' AND (withdrawn_at IS NULL OR withdrawn_at > ${before}))`
      }, Effect.orDie)

      const forget = Effect.fnUntraced(function* (id: UserId) {
        yield* sql`DELETE FROM consents WHERE user_id = ${id}`.pipe(Effect.orDie)
        yield* deleteUser(id)
      })

      /**
       * Whoever stopped before the last step of sign-up, and has not opened the app since.
       * Agreeing to matching is that step, and the consent stays when someone withdraws it. So
       * nobody who ever finished can be among them, whatever is missing from their profile.
       */
      const forgetUnfinished = Effect.gen(function* () {
        const before = (yield* Clock.currentTimeMillis) - Duration.toMillis(UNFINISHED_STAYS)
        const unfinished = yield* sql`
          SELECT user_id AS id FROM profiles
          WHERE created_at <= ${before} AND sex IS NULL AND set_up_at IS NULL
            AND closed_by IS NULL AND demo = 0
            AND NOT EXISTS (SELECT 1 FROM consents WHERE consents.user_id = profiles.user_id
              AND about = 'matching')
            AND NOT EXISTS (SELECT 1 FROM "session" WHERE "userId" = profiles.user_id
              AND "updatedAt" > ${new Date(before).toISOString()})
          LIMIT ${UNFINISHED_AT_ONCE}`.pipe(Effect.flatMap(decodeIds))
        yield* runAll(unfinished.map(({ id }) => forget(id)))
        return moreIf(unfinished.length === UNFINISHED_AT_ONCE)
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

      const close = Effect.fn("Accounts.close")(function* (id: UserId, decision: DecisionId) {
        yield* logins.ban(id)
        yield* sql`
          UPDATE profiles SET closed_by = ${decision}
          WHERE user_id = ${id} AND closed_by IS NULL`.pipe(Effect.orDie)
      })
      const reopen = Effect.fn("Accounts.reopen")(function* (id: UserId, decision: DecisionId) {
        const reopened = yield* sql`
          UPDATE profiles SET closed_by = NULL WHERE user_id = ${id} AND closed_by = ${decision}
          RETURNING user_id`.pipe(Effect.orDie)
        if (reopened.length > 0) yield* logins.unban(id)
      })

      /** Like a moderator would, so that testers see the real screens and can appeal. */
      const closeForTest = Effect.fnUntraced(function* (id: UserId) {
        if (isClosed(yield* read(id))) return
        const decision = newDecisionId()
        yield* sql`
          INSERT INTO decisions (id, about_id, measure, rule, note, decided_at, decided_by)
          VALUES (${decision}, ${id}, 'closed', 'threats',
            'Only a test. The code that ends in 1 opens the account again.',
            ${yield* Clock.currentTimeMillis}, ${BY_TEST_CODE})`.pipe(Effect.orDie)
        yield* close(id, decision)
      })
      /** Never what a moderator decided. What an appeal took back stays, because it is news. */
      const openAfterTest = Effect.fnUntraced(function* (id: UserId) {
        const closed = yield* sql`
          SELECT id FROM decisions WHERE about_id = ${id} AND decided_by = ${BY_TEST_CODE}
            AND reversed IS NOT 1`.pipe(Effect.flatMap(decodeDecisionIds), Effect.orDie)
        for (const decision of closed) {
          yield* reopen(id, decision.id)
          yield* sql`DELETE FROM decisions WHERE id = ${decision.id}`.pipe(Effect.orDie)
        }
      })

      /** What a test number's code asks for, and the code that lets it in for that. */
      const readTest = <Proof extends LoginProof>(sent: Proof) => {
        const nothing = { proof: sent, finish: (_: UserId) => Effect.void }
        if (testNumbers !== true || sent._tag !== "Phone" || !isTestNumber(sent.phone)) {
          return nothing
        }
        return closesAccount(sent.phone, sent.code)
          ? { proof: { ...sent, code: openingCode(sent.phone) }, finish: closeForTest }
          : { proof: sent, finish: openAfterTest }
      }

      const signIn = Effect.fn("Accounts.signIn")(function* (sent: LoginProof) {
        const { proof, finish } = readTest(sent)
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
        yield* finish(id)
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

      const setPhone = Effect.fn("Accounts.setPhone")(function* (me: Me, sent: PhoneProof) {
        const { proof, finish } = readTest(sent)
        yield* logins.addPhone(me.id, proof)
        yield* finish(me.id)
        return yield* read(me.id)
      })

      const switchAccount = Effect.fn("Accounts.switchAccount")(function* (
        me: Me,
        proof: PhoneProof,
      ) {
        const other = yield* signIn(proof)
        // Never one that somebody has finished, or that a moderator has closed.
        const isBegun = me.consent === null && !me.hasProfile && !isClosed(me)
        if (other.me.id === me.id || !isBegun) return other
        // Every reviewer uses the same account, so nobody's own login belongs to it.
        if (!isClosed(other.me) && proof.phone !== reviewer?.phone) {
          yield* logins.moveAll(me.id, other.me.id)
        }
        yield* forget(me.id)
        return other
      })

      return Accounts.of({
        signIn,
        signOut: auth.closeSession,
        signOutOthers: Effect.fn("Accounts.signOutOthers")(function* ({ me, sessionId }) {
          yield* sql`
            DELETE FROM "session" WHERE "userId" = ${me.id} AND "id" <> ${sessionId}`.pipe(
            Effect.orDie,
          )
        }),
        verify: Effect.fn("Accounts.verify")(function* (token) {
          const session = yield* auth.readSession(token)
          if (session === null) return yield* new Unauthorized()
          return { me: yield* read(session.userId), sessionId: session.id }
        }),
        look: read,
        setBirthDate,
        setPhone,
        switchAccount,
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
        passFaceCheck: Effect.fn("Accounts.passFaceCheck")(function* (me, result, appProof = null) {
          const now = yield* Clock.currentTimeMillis
          yield* sql`
            INSERT INTO face_checks (user_id, passed_at, passed_with, app_proof)
            VALUES (${me.id}, ${now}, ${result._tag}, ${appProof})
            ON CONFLICT (user_id) DO UPDATE SET passed_at = excluded.passed_at,
              passed_with = excluded.passed_with, app_proof = excluded.app_proof,
              asked_again_at = NULL`.pipe(Effect.orDie)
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
        takeBackFaceCheck: Effect.fn("Accounts.takeBackFaceCheck")(function* (id) {
          yield* sql`UPDATE face_checks SET asked_again_at = NULL WHERE user_id = ${id}`.pipe(
            Effect.orDie,
          )
        }),
        close,
        reopen,
        withdrawConsent: Effect.fn("Accounts.withdrawConsent")(function* (me) {
          const now = yield* Clock.currentTimeMillis
          yield* sql`
            UPDATE consents SET withdrawn_at = ${now}
            WHERE user_id = ${me.id} AND about = 'matching' AND withdrawn_at IS NULL`.pipe(
            Effect.orDie,
          )
          return yield* read(me.id)
        }),
        agreeAgain: Effect.fn("Accounts.agreeAgain")(function* (me, consent) {
          // The hourly clean-up can be late, and 30 days are 30 days.
          yield* deleteOldAnswers(me.id)
          const now = yield* read(me.id)
          if (now.next === "matching") return now
          yield* agreeTo(me.id, "matching", consent.version, consent.language)
          return yield* read(me.id)
        }),
        deleteAccount,
        cleanUp: Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis
          return yield* runAll([
            deleteOldAnswers("everyone"),
            forgetUnfinished,
            sql`DELETE FROM consents WHERE keep_until <= ${now}`,
            // A phone that never came back. Better Auth writes dates like this.
            sql`DELETE FROM "session" WHERE "expiresAt" <= ${new Date(now).toISOString()}`,
            sql`DELETE FROM confirmations WHERE expires_at <= ${now}`,
            logins.cleanUp,
            codes.cleanUp,
          ])
        }).pipe(Effect.withSpan("Accounts.cleanUp")),
      })
    }),
  )
}

/** The person behind an account, if they may use the feed and chats. */
export const personOf = ({
  me,
}: Account): Effect.Effect<Person, AccountClosed | SignUpUnfinished | ConsentWithdrawn> => {
  if (isClosed(me)) return Effect.fail(new AccountClosed())
  if (hasWithdrawn(me)) return Effect.fail(new ConsentWithdrawn())
  return me.next === null && me.name !== null
    ? Effect.succeed({ id: me.id, name: me.name })
    : Effect.fail(new SignUpUnfinished())
}

/** The same, but only with a passed face check. For everything that others notice. */
export const checkedPersonOf = (account: Account) =>
  account.me.faceCheck.state === "passed"
    ? personOf(account)
    : Effect.andThen(personOf(account), Effect.fail(new FaceCheckNeeded()))
