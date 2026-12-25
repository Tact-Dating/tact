import { assert, describe, it } from "@effect/vitest"
import { Duration, Effect } from "effect"
import { TestClock } from "effect/testing"
import { RELEASED_LOGIN_RESTS } from "../src/accounts/Logins.ts"
import { testProof } from "../src/dev/testProof.ts"
import { phoneOf, reasonOf, startAccounts } from "./startAccounts.ts"

const EMAIL = "ania@example.com"

/** Someone who signed up with Google and then connected a phone number. */
const startAnia = Effect.gen(function* () {
  const all = yield* startAccounts()
  const { signInWith, logins, phoneProof, codes, lastCode } = all
  const ania = yield* signInWith(yield* testProof("google", EMAIL))
  const google = testProof("google", EMAIL)
  const confirmWithGoogle = Effect.flatMap(google, (proof) =>
    proof._tag === "Provider" ? logins.confirm(ania, proof) : Effect.void,
  )
  const confirmWithPhone = Effect.gen(function* () {
    yield* TestClock.adjust("1 minute")
    yield* logins.sendOwnCode(ania.userId, "en", undefined)
    yield* logins.confirm(ania, { _tag: "OwnPhone", code: (yield* lastCode) ?? "" })
  })
  yield* confirmWithGoogle
  yield* logins.connect(ania, yield* phoneProof(phoneOf(1)))
  const kinds = Effect.map(logins.list(ania.userId), (list) => list.map((login) => login.kind))
  return { ...all, codes, ania, google, confirmWithGoogle, confirmWithPhone, kinds }
})

describe("how you sign in", () => {
  it.effect("shows each login partly hidden", () =>
    Effect.gen(function* () {
      const { logins, ania } = yield* startAnia
      assert.deepStrictEqual(yield* logins.list(ania.userId), [
        { kind: "google", label: "a•••@example.com" },
        { kind: "phone", label: "+48 ••• ••• 001" },
      ])
    }).pipe(Effect.scoped),
  )

  it.effect("a connected login opens the same account", () =>
    Effect.gen(function* () {
      const { signInWith, phoneProof, ania } = yield* startAnia
      yield* TestClock.adjust("1 minute")
      assert.strictEqual((yield* signInWith(yield* phoneProof(phoneOf(1)))).userId, ania.userId)
    }).pipe(Effect.scoped),
  )

  it.effect("every change needs its own fresh confirmation", () =>
    Effect.gen(function* () {
      const { logins, ania, confirmWithGoogle, kinds } = yield* startAnia
      const apple = yield* testProof("apple", EMAIL)
      assert.strictEqual(yield* reasonOf(logins.connect(ania, apple)), "confirmFirst")
      yield* confirmWithGoogle
      yield* TestClock.adjust("15 minutes")
      assert.strictEqual(yield* reasonOf(logins.disconnect(ania, "phone")), "confirmFirst")
      yield* confirmWithGoogle
      yield* logins.connect(ania, apple)
      assert.strictEqual(yield* reasonOf(logins.disconnect(ania, "phone")), "confirmFirst")
      assert.deepStrictEqual(yield* kinds, ["google", "apple", "phone"])
    }).pipe(Effect.scoped),
  )

  it.effect("only an own login confirms a change", () =>
    Effect.gen(function* () {
      const { logins, ania } = yield* startAnia
      const other = yield* testProof("google", "marek@example.com")
      if (other._tag !== "Provider") return
      assert.strictEqual(yield* reasonOf(logins.confirm(ania, other)), "notVerified")
    }).pipe(Effect.scoped),
  )

  it.effect("the login that goes can't confirm its own removal", () =>
    Effect.gen(function* () {
      const { logins, ania, confirmWithGoogle, confirmWithPhone, kinds } = yield* startAnia
      yield* confirmWithGoogle
      assert.strictEqual(yield* reasonOf(logins.disconnect(ania, "google")), "confirmFirst")
      yield* confirmWithPhone
      yield* logins.disconnect(ania, "google")
      assert.deepStrictEqual(yield* kinds, ["phone"])
    }).pipe(Effect.scoped),
  )

  it.effect("the last login stays, also when both are removed at once", () =>
    Effect.gen(function* () {
      const { logins, ania, sql, now, kinds } = yield* startAnia
      // Two phones with the same account, each with its own confirmation.
      const expires = (yield* now) + 60_000
      yield* sql`INSERT INTO "session" SELECT 'other', "expiresAt", 'other', "createdAt",
        "updatedAt", NULL, NULL, "userId" FROM "session" LIMIT 1`
      yield* sql`INSERT INTO confirmations VALUES (${ania.sessionId}, 'google', ${expires}),
        ('other', 'phone', ${expires})`
      const results = yield* Effect.all(
        [
          Effect.exit(logins.disconnect(ania, "phone")),
          Effect.exit(logins.disconnect({ ...ania, sessionId: "other" }, "google")),
        ],
        { concurrency: 2 },
      )
      assert.strictEqual(results.filter((each) => each._tag === "Success").length, 1)
      assert.strictEqual((yield* kinds).length, 1)
    }).pipe(Effect.scoped),
  )

  it.effect("a login of someone else is refused, but only after the code", () =>
    Effect.gen(function* () {
      const { logins, signInWith, phoneProof, ania, confirmWithGoogle, kinds } = yield* startAnia
      yield* signInWith(yield* phoneProof(phoneOf(2)))
      yield* confirmWithGoogle
      const guess = { _tag: "Phone", phone: phoneOf(3), code: "123456" } as const
      assert.strictEqual(yield* reasonOf(logins.connect(ania, guess)), "codeExpired")
      yield* TestClock.adjust("1 minute")
      const theirs = yield* phoneProof(phoneOf(2))
      const wrong = { ...theirs, code: theirs.code === "000000" ? "000001" : "000000" }
      assert.strictEqual(yield* reasonOf(logins.connect(ania, wrong)), "wrongCode")
      assert.strictEqual(yield* reasonOf(logins.connect(ania, theirs)), "taken")
      assert.deepStrictEqual(yield* kinds, ["google", "phone"])
    }).pipe(Effect.scoped),
  )
})

describe("a disconnected login", () => {
  const wait = Duration.toMillis(RELEASED_LOGIN_RESTS)

  it.effect("opens no new account for 30 days", () =>
    Effect.gen(function* () {
      const { accounts, logins, ania, confirmWithGoogle, phoneProof } = yield* startAnia
      yield* confirmWithGoogle
      yield* logins.disconnect(ania, "phone")
      yield* TestClock.adjust("1 minute")
      const refused = yield* Effect.flip(accounts.signIn(yield* phoneProof(phoneOf(1))))
      assert.deepInclude(refused, { reason: "resting", retryAfter: wait - 60_000 })
      yield* TestClock.adjust("30 days")
      const fresh = yield* accounts.signIn(yield* phoneProof(phoneOf(1)))
      assert.notStrictEqual(fresh.me.id, ania.userId)
    }).pipe(Effect.scoped),
  )

  it.effect("can always come back to its own account, but not go to another", () =>
    Effect.gen(function* () {
      const { logins, ania, signInWith, confirmWithGoogle, phoneProof, kinds } = yield* startAnia
      yield* confirmWithGoogle
      yield* logins.disconnect(ania, "phone")

      const marek = yield* signInWith(yield* testProof("google", "marek@example.com"))
      const proof = yield* testProof("google", "marek@example.com")
      if (proof._tag === "Provider") yield* logins.confirm(marek, proof)
      yield* TestClock.adjust("1 minute")
      const number = yield* phoneProof(phoneOf(1))
      assert.strictEqual(yield* reasonOf(logins.connect(marek, number)), "resting")

      yield* confirmWithGoogle
      yield* TestClock.adjust("1 minute")
      yield* logins.connect(ania, yield* phoneProof(phoneOf(1)))
      assert.deepStrictEqual(yield* kinds, ["google", "phone"])
    }).pipe(Effect.scoped),
  )

  it.effect("a changed number rests too, and the new one opens the account", () =>
    Effect.gen(function* () {
      const { accounts, logins, ania, signInWith, confirmWithPhone, phoneProof } = yield* startAnia
      yield* confirmWithPhone
      yield* logins.connect(ania, yield* phoneProof(phoneOf(2)))
      yield* TestClock.adjust("1 minute")
      const old = yield* phoneProof(phoneOf(1))
      assert.strictEqual(yield* reasonOf(accounts.signIn(old)), "resting")
      assert.strictEqual((yield* signInWith(yield* phoneProof(phoneOf(2)))).userId, ania.userId)
    }).pipe(Effect.scoped),
  )

  it.effect("can't be dodged with the same email at another provider", () =>
    Effect.gen(function* () {
      const { accounts, logins, ania, confirmWithPhone } = yield* startAnia
      yield* confirmWithPhone
      yield* logins.disconnect(ania, "google")
      const apple = yield* testProof("apple", "ania@example.com")
      assert.strictEqual(yield* reasonOf(accounts.signIn(apple)), "resting")

      // Back at its own account, and then swapped for another one.
      yield* confirmWithPhone
      yield* logins.connect(ania, yield* testProof("google", "ania@example.com"))
      yield* confirmWithPhone
      yield* logins.connect(ania, yield* testProof("google", "other@example.com"))
      assert.strictEqual(yield* reasonOf(accounts.signIn(apple)), "resting")
      yield* TestClock.adjust("30 days")
      yield* accounts.signIn(yield* testProof("apple", "ania@example.com"))
    }).pipe(Effect.scoped),
  )
})
