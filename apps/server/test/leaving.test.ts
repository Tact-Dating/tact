import { assert, describe, it } from "@effect/vitest"
import { hasToAgreeAgain, hasWithdrawn, MATCHING_CONSENT, type Me } from "@tact/api"
import { Clock, Context, Duration, Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import { CONSENT_PROOF_STAYS, personOf } from "../src/accounts/Accounts.ts"
import { ChatDirectory } from "../src/chat/ChatDirectory.ts"
import { testProof } from "../src/dev/testProof.ts"
import { newChatId } from "../src/region.ts"
import { phoneOf, reasonOf, startAccounts } from "./startAccounts.ts"

const consent = { version: MATCHING_CONSENT.version, language: "en" } as const
const matching = { sex: "woman", wantsToMeet: ["man"], consent } as const

const start = Effect.gen(function* () {
  const all = yield* startAccounts()
  const { accounts, sql } = all
  const finish = Effect.fnUntraced(function* (me: Me) {
    yield* accounts.setBirthDate(me, "1995-04-23")
    yield* accounts.setName(me, "Ania")
    return yield* accounts.setMatching(me, matching)
  })
  const rows = (table: string) =>
    sql`SELECT * FROM ${sql(table)}`.pipe(Effect.map((found) => found.map((row) => ({ ...row }))))
  const answers = Effect.map(rows("profiles"), ([row]) => [row?.sex, row?.wants_to_meet])
  return { ...all, finish, rows, answers }
})

describe("deleting an account", () => {
  it.effect("leaves only the scrambled logins and the proof of consent", () =>
    Effect.gen(function* () {
      const { accounts, logins, signInWith, phoneProof, finish, rows, now } = yield* start
      const ania = yield* signInWith(yield* phoneProof(phoneOf(1)))
      yield* finish(ania.me)
      yield* TestClock.adjust("1 minute")
      const { code } = yield* phoneProof(phoneOf(1))
      yield* logins.confirm(ania, { _tag: "OwnPhone", code })
      yield* logins.connect(ania, yield* testProof("google", "ania@example.com"))
      const other = yield* signInWith(yield* phoneProof(phoneOf(2)))
      yield* accounts.passFaceCheck(ania.me, { _tag: "OnPhone" })
      yield* accounts.passFaceCheck(other.me, { _tag: "OnPhone" })

      yield* accounts.deleteAccount(ania.userId)
      yield* Effect.flip(accounts.verify(ania.token))
      yield* accounts.verify(other.token)
      for (const table of ["user", "session", "account", "profiles", "face_checks"]) {
        assert.strictEqual((yield* rows(table)).length, 1, table)
      }
      const kept = yield* rows("consents")
      const until = (yield* now) + Duration.toMillis(CONSENT_PROOF_STAYS)
      assert.deepStrictEqual(
        kept.filter((row) => row.user_id === ania.userId).map((row) => [row.about, row.keep_until]),
        [
          ["terms", until],
          ["matching", until],
        ],
      )
      const text = JSON.stringify([yield* rows("released_logins"), kept])
      for (const readable of [phoneOf(1), "ania@", "a•••", "1995-04-23"])
        assert.notInclude(text, readable)
    }).pipe(Effect.scoped),
  )

  it.effect("lets its logins open a new account after 30 days, not before", () =>
    Effect.gen(function* () {
      const { accounts, signInWith, phoneProof, finish } = yield* start
      const phone = phoneOf(1)
      const first = yield* signInWith(yield* phoneProof(phone))
      yield* finish(first.me)
      yield* accounts.deleteAccount(first.userId)
      yield* TestClock.adjust("29 days")
      const early = yield* Effect.flip(accounts.signIn(yield* phoneProof(phone)))
      assert.deepInclude(early, { reason: "resting", retryAfter: Duration.toMillis("1 day") })
      yield* TestClock.adjust("1 day")
      const again = yield* signInWith(yield* phoneProof(phone))
      assert.notStrictEqual(again.userId, first.userId)
      assert.strictEqual(again.me.next, "birthDate")
    }).pipe(Effect.scoped),
  )

  it.effect("can't be dodged with the same email at another provider", () =>
    Effect.gen(function* () {
      const { accounts, signInWith } = yield* start
      const { userId } = yield* signInWith(yield* testProof("google", "ania@example.com"))
      yield* accounts.deleteAccount(userId)
      const apple = yield* testProof("apple", "ania@example.com")
      assert.strictEqual(yield* reasonOf(accounts.signIn(apple)), "resting")
      yield* accounts.signIn(yield* testProof("apple", "marek@example.com"))
      yield* TestClock.adjust("30 days")
      yield* accounts.signIn(yield* testProof("apple", "ania@example.com"))
    }).pipe(Effect.scoped),
  )
})

describe("the consent", () => {
  it.effect("can be withdrawn and given again, and both are on record", () =>
    Effect.gen(function* () {
      const { accounts, signInWith, phoneProof, finish, answers, rows } = yield* start
      const { me, token } = yield* signInWith(yield* phoneProof(phoneOf(1)))
      const done = yield* finish(me)
      assert.isNull(done.consent?.withdrawnAt)
      yield* TestClock.adjust("1 hour")

      const withdrawn = yield* accounts.withdrawConsent(done)
      assert.isNumber(withdrawn.consent?.withdrawnAt)
      const refused = yield* Effect.flip(personOf(yield* accounts.verify(token)))
      assert.strictEqual(refused._tag, "ConsentWithdrawn")
      // Tapping twice doesn't move the 30 days.
      yield* TestClock.adjust("1 day")
      assert.deepStrictEqual(yield* accounts.withdrawConsent(withdrawn), withdrawn)

      yield* TestClock.adjust("28 days")
      yield* accounts.cleanUp
      const again = yield* accounts.agreeAgain(withdrawn, { ...consent, language: "pl" })
      assert.isNull(again.consent?.withdrawnAt)
      assert.isNull(again.next)
      yield* personOf(yield* accounts.verify(token))
      yield* TestClock.adjust("60 days")
      yield* accounts.cleanUp
      assert.deepStrictEqual(yield* answers, ["woman", '["man"]'])
      const given = (yield* rows("consents")).filter((row) => row.about === "matching")
      assert.deepStrictEqual(
        given.map((row) => [row.language, row.withdrawn_at === null]),
        [
          ["en", false],
          ["pl", true],
        ],
      )
    }).pipe(Effect.scoped),
  )

  it.effect("is asked for again when the words have changed, and both are on record", () =>
    Effect.gen(function* () {
      const { accounts, signInWith, phoneProof, finish, rows, sql } = yield* start
      const { me, token } = yield* signInWith(yield* phoneProof(phoneOf(1)))
      assert.isFalse(hasToAgreeAgain(yield* finish(me)))
      yield* sql`UPDATE consents SET version = 1 WHERE about = 'matching'`
      const asked = yield* accounts.look(me.id)
      assert.isTrue(hasToAgreeAgain(asked))
      // Apps from before don't know about it, so the server lets them go on.
      yield* personOf(yield* accounts.verify(token))

      yield* TestClock.adjust("1 minute")
      assert.isFalse(hasToAgreeAgain(yield* accounts.agreeAgain(asked, consent)))
      const given = (yield* rows("consents")).filter((row) => row.about === "matching")
      assert.deepStrictEqual(
        given.map((row) => row.version),
        [1, MATCHING_CONSENT.version],
      )
      const withdrawn = yield* accounts.withdrawConsent(asked)
      assert.isTrue(hasWithdrawn(withdrawn))
      assert.isFalse(hasToAgreeAgain(withdrawn))
    }).pipe(Effect.scoped),
  )

  it.effect("deletes the answers after 30 days, and only those", () =>
    Effect.gen(function* () {
      const { accounts, profiles, signInWith, phoneProof, finish, answers, rows } = yield* start
      const { me } = yield* signInWith(yield* phoneProof(phoneOf(1)))
      const done = yield* finish(me)
      yield* profiles.save(me.id, { tastes: ["kisses"], line: "Tea?" })
      yield* accounts.withdrawConsent(done)
      yield* TestClock.adjust(Duration.subtract(Duration.days(30), Duration.minutes(1)))
      yield* accounts.cleanUp
      assert.deepStrictEqual(yield* answers, ["woman", '["man"]'])
      yield* TestClock.adjust("1 minute")
      yield* accounts.cleanUp
      assert.deepStrictEqual(yield* answers, [null, null])
      assert.deepInclude((yield* rows("profiles"))[0], {
        name: "Ania",
        birth_date: "1995-04-23",
        tastes: "[]",
        line: "Tea?",
      })
    }).pipe(Effect.scoped),
  )

  it.effect("needs new answers after 30 days, even when the clean-up is late", () =>
    Effect.gen(function* () {
      const { accounts, signInWith, phoneProof, finish, answers } = yield* start
      const { me, token } = yield* signInWith(yield* phoneProof(phoneOf(1)))
      const withdrawn = yield* accounts.withdrawConsent(yield* finish(me))
      yield* TestClock.adjust("30 days")
      const asked = yield* accounts.agreeAgain(withdrawn, consent)
      assert.strictEqual(asked.next, "matching")
      assert.isNumber(asked.consent?.withdrawnAt)
      assert.deepStrictEqual(yield* answers, [null, null])
      const back = yield* accounts.setMatching(asked, matching)
      assert.isNull(back.next)
      assert.isNull(back.consent?.withdrawnAt)
      yield* personOf(yield* accounts.verify(token))
    }).pipe(Effect.scoped),
  )
})

it.effect("the clean-up forgets logins, codes and proof when their time is over", () =>
  Effect.gen(function* () {
    const { accounts, signInWith, phoneProof, finish, count } = yield* start
    const { userId } = yield* signInWith(yield* phoneProof(phoneOf(1)))
    const other = yield* signInWith(yield* phoneProof(phoneOf(2)))
    yield* finish(other.me)
    yield* accounts.deleteAccount(userId)
    yield* TestClock.adjust("1 day")
    yield* accounts.cleanUp
    assert.strictEqual(yield* count("phone_codes"), 0)
    assert.strictEqual(yield* count("released_logins"), 1)
    yield* TestClock.adjust("29 days")
    yield* accounts.cleanUp
    assert.strictEqual(yield* count("released_logins"), 0)
    assert.strictEqual(yield* count("consents"), 3)
    yield* TestClock.adjust(CONSENT_PROOF_STAYS)
    yield* accounts.cleanUp
    // The other person still has their account.
    assert.strictEqual(yield* count("consents"), 2)
  }).pipe(Effect.scoped),
)

it.effect("the chat list knows who withdrew and who is gone", () =>
  Effect.gen(function* () {
    const { accounts, signInWith, phoneProof, finish, sql } = yield* start
    const directory = Context.get(
      yield* Layer.build(
        ChatDirectory.layer.pipe(Layer.provide(Layer.succeed(SqlClient.SqlClient, sql))),
      ),
      ChatDirectory,
    )
    const join = (n: number) =>
      Effect.gen(function* () {
        const { me } = yield* signInWith(yield* phoneProof(phoneOf(n)))
        return yield* finish(me)
      })
    const ania = yield* join(1)
    const marek = yield* join(2)
    const people = [
      { id: ania.id, name: "Ania" },
      { id: marek.id, name: "Marek" },
    ] as const
    const id = newChatId()
    yield* directory.add({ id, people }, 0, 1)
    assert.strictEqual(yield* directory.standingOf(people), "open")
    yield* accounts.withdrawConsent(ania)
    assert.strictEqual(yield* directory.standingOf(people), "paused")
    yield* TestClock.adjust("1 minute")
    yield* accounts.agreeAgain(ania, consent)
    assert.strictEqual(yield* directory.standingOf(people), "open")
    assert.deepStrictEqual(yield* directory.leftBehind, [])
    yield* accounts.deleteAccount(marek.id)
    assert.strictEqual(yield* directory.standingOf(people), "gone")
    assert.deepStrictEqual(yield* directory.leftBehind, [id])
    assert.deepStrictEqual(yield* directory.idsFor(marek.id), [id])
  }).pipe(Effect.scoped),
)

describe("a sign-up that nobody finished", () => {
  it.effect("is forgotten after 30 days, and leaves the login free", () =>
    Effect.gen(function* () {
      const { accounts, signInWith, phoneProof, rows, sql } = yield* start
      const { me } = yield* signInWith(yield* phoneProof(phoneOf(1)))
      yield* accounts.setBirthDate(me, "1995-04-23")
      yield* accounts.setName(me, "Ania")
      const lastHere = (at: number) =>
        sql`UPDATE "session" SET "updatedAt" = ${new Date(at).toISOString()}`
      const began = yield* Clock.currentTimeMillis
      yield* lastHere(began)
      yield* TestClock.adjust(Duration.subtract(Duration.days(30), Duration.minutes(1)))
      yield* accounts.cleanUp
      assert.lengthOf(yield* rows("profiles"), 1)

      // Back again, just in time.
      yield* lastHere(yield* Clock.currentTimeMillis)
      yield* TestClock.adjust("2 minutes")
      yield* accounts.cleanUp
      assert.lengthOf(yield* rows("profiles"), 1)

      yield* TestClock.adjust("30 days")
      yield* accounts.cleanUp
      for (const table of ["user", "session", "account", "profiles", "consents"])
        assert.lengthOf(yield* rows(table), 0, table)
      assert.lengthOf(yield* rows("released_logins"), 0)
      yield* signInWith(yield* phoneProof(phoneOf(1)))
    }).pipe(Effect.scoped),
  )

  it.effect("is never an account that was finished, however long nobody uses it", () =>
    Effect.gen(function* () {
      const { accounts, signInWith, phoneProof, finish, rows, sql } = yield* start
      const people = []
      for (const at of [1, 2, 3, 4]) {
        const { me } = yield* signInWith(yield* phoneProof(phoneOf(at)))
        people.push(yield* finish(me))
      }
      // The others have no profile yet. One of them never comes back after withdrawing the
      // consent, so the answers go, and one agrees again after that.
      const [first, second, third] = people
      if (!first || !second || !third) return assert.fail()
      yield* sql`UPDATE profiles SET set_up_at = 1 WHERE user_id = ${first.id}`
      const withdrawn = yield* accounts.withdrawConsent(second)
      yield* accounts.withdrawConsent(third)
      yield* sql`DELETE FROM "session"`
      yield* TestClock.adjust(`${5 * 366} days`)
      yield* accounts.cleanUp
      yield* accounts.agreeAgain(yield* accounts.look(withdrawn.id), consent)
      yield* accounts.cleanUp
      assert.sameMembers(
        (yield* rows("profiles")).map((row) => row.user_id),
        people.map(({ id }) => id),
      )
      assert.lengthOf(yield* rows("user"), 4)
    }).pipe(Effect.scoped),
  )
})
