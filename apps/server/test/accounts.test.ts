import { assert, describe, it } from "@effect/vitest"
import { ADULT_AGE, Language, type Me, PhoneNumber } from "@tact/api"
import { Duration, Effect, Redacted, Ref } from "effect"
import { TestClock } from "effect/testing"
import { checkedPersonOf, personOf } from "../src/accounts/Accounts.ts"
import { codeText } from "../src/accounts/codeText.ts"
import { networkOf } from "../src/accounts/network.ts"
import { CODE_LIMITS } from "../src/accounts/PhoneCodes.ts"
import { dayInCountry } from "../src/country.ts"
import { testProof } from "../src/dev/testProof.ts"
import { isTestToken } from "../src/dev/testProvider.ts"
import { newDecisionId } from "../src/region.ts"
import { phoneOf, reasonOf, startAccounts } from "./startAccounts.ts"

const ADULT = "1995-04-23"

/** The birthday of someone who turns `years` in `days` days. */
const turning = (years: number, days: number, now: number) => {
  const day = dayInCountry(now + Duration.toMillis(Duration.days(days)))
  return `${Number(day.slice(0, 4)) - years}${day.slice(4)}`
}

describe("signing in", () => {
  it.effect("opens one account for a phone number and finds it again", () =>
    Effect.gen(function* () {
      const { signInWith, phoneProof, count, sql, now } = yield* startAccounts()
      const first = yield* signInWith(yield* phoneProof(phoneOf(1)))
      assert.match(first.userId, /^eu_user_[0-9a-f-]{36}$/)
      assert.deepStrictEqual(first.me, {
        id: first.userId,
        name: null,
        next: "birthDate",
        consent: null,
        faceCheck: { state: "notDone", passedAt: null },
        hasProfile: false,
        decision: null,
        quietUntil: null,
        lateCancels: 0,
      })
      yield* TestClock.adjust("1 minute")
      const second = yield* signInWith(yield* phoneProof(phoneOf(1)))
      assert.strictEqual(second.userId, first.userId)
      assert.strictEqual(yield* count("user"), 1)
      assert.deepInclude((yield* sql`SELECT * FROM profiles`)[0], {
        user_id: first.userId,
        country: "PL",
        created_at: (yield* now) - 60_000,
      })
      assert.deepInclude((yield* sql`SELECT * FROM consents`)[0], { about: "terms", version: 1 })
    }).pipe(Effect.scoped),
  )

  it.effect("a test code closes the account like a moderator would, and another opens it", () =>
    Effect.gen(function* () {
      const { accounts, count, decisions, moderation, signInWith, sql } = yield* startAccounts({
        clientIds: { google: [], apple: [] },
        testNumbers: true,
      })
      const signIn = (code: string) =>
        Effect.map(
          signInWith({ _tag: "Phone", phone: PhoneNumber.make("+48100000007"), code }),
          ({ me }) => me,
        )
      const me = yield* signIn("700001")
      const first = (yield* signIn("700002")).decision
      assert.deepInclude(first, { measure: "closed", appeal: "possible" })
      assert.strictEqual((yield* signIn("700002")).decision?.id, first?.id)
      if (!first) return assert.fail("No decision")
      yield* decisions.appeal(me.id, first.id, "joke", "")
      assert.strictEqual((yield* signIn("700002")).decision?.appeal, "waiting")
      assert.lengthOf((yield* moderation.queue).appeals, 1)

      const open = yield* signIn("700001")
      assert.strictEqual(open.id, me.id)
      assert.isNull(open.decision)
      assert.lengthOf((yield* moderation.queue).appeals, 0)
      assert.strictEqual(yield* count("banned_logins"), 0)

      const second = (yield* signIn("700002")).decision
      if (!second) return assert.fail("No decision")
      yield* decisions.appeal(me.id, second.id, "joke", "")
      yield* moderation.decideAppeal("Ola", second.id, true)
      assert.isNull((yield* signIn("700001")).decision)
      assert.lengthOf((yield* decisions.newsFor(me.id)).decisions, 1)

      // What a moderator decided stays.
      const real = newDecisionId()
      yield* accounts.close(me.id, real)
      yield* signIn("700001")
      assert.deepInclude((yield* sql`SELECT closed_by FROM profiles`)[0], { closed_by: real })
    }).pipe(Effect.scoped),
  )

  it.effect("a test number needs no text, and its code decides what happens", () =>
    Effect.gen(function* () {
      const { accounts, codes, count, signInWith, texts } = yield* startAccounts({
        clientIds: { google: [], apple: [] },
        testNumbers: true,
      })
      const proof = (last: number, code: string) =>
        ({
          _tag: "Phone",
          phone: PhoneNumber.make(`+4810000000${last}`),
          code,
        }) as const
      const reason = (last: number, code: string) => reasonOf(accounts.signIn(proof(last, code)))

      // No limit: testers sign in again and again.
      for (let n = 0; n < 10; n++) yield* codes.send(proof(7, "").phone, "en", undefined)
      assert.lengthOf(yield* Ref.get(texts), 0)
      assert.strictEqual(yield* reason(7, "700005"), "banned")
      assert.strictEqual(yield* reason(7, "700003"), "resting")
      assert.strictEqual(yield* reason(7, "700004"), "codeExpired")
      for (const code of ["700000", "700006", "800001", "710001"]) {
        assert.strictEqual(yield* reason(7, code), "wrongCode", code)
      }
      assert.strictEqual(yield* count("user"), 0)

      const seven = yield* signInWith(proof(7, "700001"))
      assert.strictEqual((yield* signInWith(proof(7, "700001"))).userId, seven.userId)
      assert.notStrictEqual((yield* signInWith(proof(0, "000001"))).userId, seven.userId)

      // A deleted test account can be opened again right away.
      yield* accounts.deleteAccount(seven.userId)
      assert.notStrictEqual((yield* signInWith(proof(7, "700001"))).userId, seven.userId)

      // The next number up is like any other.
      yield* codes.send(PhoneNumber.make("+48100000010"), "en", undefined)
      assert.lengthOf(yield* Ref.get(texts), 1)
    }).pipe(Effect.scoped),
  )

  it.effect("test numbers are like any other until they are switched on", () =>
    Effect.gen(function* () {
      const { accounts, codes, texts } = yield* startAccounts()
      const phone = PhoneNumber.make("+48100000001")
      yield* codes.send(phone, "en", undefined)
      assert.lengthOf(yield* Ref.get(texts), 1)
      const signIn = accounts.signIn({ _tag: "Phone", phone, code: "100001" })
      assert.strictEqual(yield* reasonOf(signIn), "wrongCode")
    }).pipe(Effect.scoped),
  )

  it.effect("two taps at once still open one account", () =>
    Effect.gen(function* () {
      const { accounts, count } = yield* startAccounts()
      const proof = yield* testProof("google", "ania@example.com")
      const both = yield* Effect.all([accounts.signIn(proof), accounts.signIn(proof)], {
        concurrency: 2,
      })
      assert.strictEqual(both[0].me.id, both[1].me.id)
      for (const table of ["user", "profiles", "account", "consents"]) {
        assert.strictEqual(yield* count(table), 1, table)
      }
    }).pipe(Effect.scoped),
  )

  it.effect("keeps no email, name, number or code that can be read", () =>
    Effect.gen(function* () {
      const { signInWith, phoneProof, lastCode, sql } = yield* startAccounts()
      const { token } = yield* signInWith(yield* testProof("google", "ania.nowak@example.com"))
      yield* signInWith(yield* phoneProof(phoneOf(7)))
      const stored: Record<string, unknown> = {}
      for (const table of ["user", "session", "account", "phone_codes", "consents", "profiles"]) {
        stored[table] = yield* sql`SELECT * FROM ${sql(table)}`
      }
      const text = JSON.stringify(stored)
      assert.notInclude(text, "ania.nowak@")
      assert.notInclude(text, token)
      assert.notInclude(text, `"${yield* lastCode}"`)
      assert.include(text, "a•••@example.com")
      assert.include(text, "+48 ••• ••• 007")
      // The number is needed to sign in and to send codes. It is in one place only.
      assert.strictEqual(text.split(phoneOf(7)).length, 2)
    }).pipe(Effect.scoped),
  )

  it.effect("notices the same person coming back in another way", () =>
    Effect.gen(function* () {
      const { accounts, signInWith } = yield* startAccounts()
      yield* signInWith(yield* testProof("google", "ania@example.com"))
      const apple = yield* testProof("apple", "ania@example.com")
      assert.strictEqual(yield* reasonOf(accounts.signIn(apple)), "otherWay")
    }).pipe(Effect.scoped),
  )

  it.effect("refuses a token that was made for another try", () =>
    Effect.gen(function* () {
      const { accounts } = yield* startAccounts()
      const stolen = yield* testProof("google", "ania@example.com", { nonce: "other" })
      assert.strictEqual(yield* reasonOf(accounts.signIn(stolen)), "notVerified")
    }).pipe(Effect.scoped),
  )

  it.effect("ends with signing out, and a changed token never works", () =>
    Effect.gen(function* () {
      const { accounts, signInWith, phoneProof } = yield* startAccounts()
      const { token } = yield* signInWith(yield* phoneProof(phoneOf(1)))
      const [id = "", signature = ""] = token.split(".")
      const flipped = signature.startsWith("A") ? "B" : "A"
      for (const wrong of ["", "nonsense", id, `${id}.`, `${id}.${flipped}${signature.slice(1)}`]) {
        assert.strictEqual((yield* Effect.flip(accounts.verify(wrong)))._tag, "Unauthorized")
      }
      // Has to survive as a WebSocket subprotocol.
      assert.match(token, /^[\w.-]+$/)
      yield* accounts.verify(token)
      yield* accounts.signOut(token)
      yield* Effect.flip(accounts.verify(token))
    }).pipe(Effect.scoped),
  )

  it.effect("ends on every other phone at once, but only for the same person", () =>
    Effect.gen(function* () {
      const { accounts, signInWith, phoneProof } = yield* startAccounts()
      const other = yield* signInWith(yield* phoneProof(phoneOf(2)))
      const lost = yield* signInWith(yield* phoneProof(phoneOf(1)))
      yield* TestClock.adjust("2 minutes")
      const here = yield* signInWith(yield* phoneProof(phoneOf(1)))
      assert.strictEqual(here.userId, lost.userId)
      yield* accounts.signOutOthers(yield* accounts.verify(here.token))
      assert.strictEqual((yield* Effect.flip(accounts.verify(lost.token)))._tag, "Unauthorized")
      yield* accounts.verify(here.token)
      yield* accounts.verify(other.token)
    }).pipe(Effect.scoped),
  )
})

describe("phone codes", () => {
  it.effect("work once, for five minutes, and allow five tries", () =>
    Effect.gen(function* () {
      const { accounts, phoneProof } = yield* startAccounts()
      const phone = phoneOf(1)
      const used = yield* phoneProof(phone)
      yield* accounts.signIn(used)
      assert.strictEqual(yield* reasonOf(accounts.signIn(used)), "codeExpired")

      yield* TestClock.adjust("1 minute")
      const old = yield* phoneProof(phone)
      yield* TestClock.adjust("5 minutes")
      assert.strictEqual(yield* reasonOf(accounts.signIn(old)), "codeExpired")

      const right = yield* phoneProof(phone)
      const wrong = { ...right, code: right.code === "000000" ? "000001" : "000000" }
      for (let n = 1; n <= 5; n++) {
        assert.strictEqual(yield* reasonOf(accounts.signIn(wrong)), "wrongCode")
      }
      assert.strictEqual(yield* reasonOf(accounts.signIn(right)), "codeExpired")
    }).pipe(Effect.scoped),
  )

  it.effect("a new code replaces the one before it", () =>
    Effect.gen(function* () {
      const { accounts, phoneProof } = yield* startAccounts()
      const first = yield* phoneProof(phoneOf(1))
      yield* TestClock.adjust("1 minute")
      const second = yield* phoneProof(phoneOf(1))
      if (first.code !== second.code) {
        assert.strictEqual(yield* reasonOf(accounts.signIn(first)), "wrongCode")
      }
      yield* accounts.signIn(second)
    }).pipe(Effect.scoped),
  )

  it.effect("go to one number once a minute and five times a day", () =>
    Effect.gen(function* () {
      const { codes, texts } = yield* startAccounts()
      const phone = phoneOf(1)
      for (let n = 1; n <= 5; n++) {
        yield* codes.send(phone, "en", undefined)
        const refused = yield* Effect.flip(codes.send(phone, "en", undefined))
        if (n < 5) assert.deepInclude(refused, { reason: "tooManyCodes", retryAfter: 60_000 })
        yield* TestClock.adjust("1 minute")
      }
      const refused = yield* Effect.flip(codes.send(phone, "en", undefined))
      const day = Duration.toMillis("1 day")
      assert.deepInclude(refused, { reason: "tooManyCodes", retryAfter: day - 5 * 60_000 })
      assert.strictEqual((yield* Ref.get(texts)).length, 5)
      yield* codes.send(phoneOf(2), "en", undefined)
    }).pipe(Effect.scoped),
  )

  it.effect("have a limit for one address, also when all requests come at once", () =>
    Effect.gen(function* () {
      const { codes, texts } = yield* startAccounts()
      const tries = Array.from({ length: 30 }, (_, n) =>
        // One home has many IPv6 addresses.
        Effect.exit(codes.send(phoneOf(n), "en", `2a02:a310:8000:1::${n + 1}`)),
      )
      yield* Effect.all(tries, { concurrency: "unbounded" })
      assert.strictEqual((yield* Ref.get(texts)).length, 20)
      yield* codes.send(phoneOf(100), "en", "2a02:a310:8000:2::1")
    }).pipe(Effect.scoped),
  )

  it.effect("have a limit for everyone together, so a bill can't run away", () =>
    Effect.gen(function* () {
      const { codes, texts } = yield* startAccounts()
      const { codes: most } = CODE_LIMITS[4]
      for (let n = 0; n < most; n++) yield* codes.send(phoneOf(n), "en", undefined)
      assert.strictEqual(
        yield* reasonOf(codes.send(phoneOf(most), "en", undefined)),
        "tooManyCodes",
      )
      assert.strictEqual((yield* Ref.get(texts)).length, most)
      yield* TestClock.adjust("1 day")
      yield* codes.send(phoneOf(most), "en", undefined)
    }).pipe(Effect.scoped),
  )

  it.effect("have a limit for other countries, which leaves Poland alone", () =>
    Effect.gen(function* () {
      const { codes, texts } = yield* startAccounts()
      const { codes: most } = CODE_LIMITS[3]
      const abroad = (n: number) => PhoneNumber.make(`+380${500_000_000 + n}`)
      for (let n = 0; n < most; n++) yield* codes.send(abroad(n), "uk", undefined)
      assert.strictEqual(yield* reasonOf(codes.send(abroad(most), "uk", undefined)), "tooManyCodes")
      yield* codes.send(phoneOf(1), "pl", undefined)
      assert.strictEqual((yield* Ref.get(texts)).length, most + 1)
    }).pipe(Effect.scoped),
  )

  it.effect("don't count when the text could not be sent", () =>
    Effect.gen(function* () {
      const { codes, textsDown } = yield* startAccounts()
      yield* Ref.set(textsDown, true)
      assert.strictEqual(yield* reasonOf(codes.send(phoneOf(1), "en", undefined)), "unavailable")
      yield* Ref.set(textsDown, false)
      yield* codes.send(phoneOf(1), "en", undefined)
    }).pipe(Effect.scoped),
  )
})

describe("sign-up", () => {
  it.effect("asks for the birth date, the name and who to meet, in that order", () =>
    Effect.gen(function* () {
      const { accounts, signInWith, phoneProof, sql } = yield* startAccounts()
      const { me, token } = yield* signInWith(yield* phoneProof(phoneOf(1)))
      const born = yield* accounts.setBirthDate(me, ADULT)
      assert.strictEqual(born.next, "name")
      const named = yield* accounts.setName(born, "Paper Lantern")
      assert.strictEqual(named.next, "matching")
      const early = yield* accounts.verify(token)
      assert.strictEqual((yield* Effect.flip(personOf(early)))._tag, "SignUpUnfinished")

      const done = yield* accounts.setMatching(named, {
        sex: "woman",
        wantsToMeet: ["man", "woman"],
        consent: { version: 1, language: "uk" },
      })
      assert.strictEqual(done.next, null)
      assert.deepStrictEqual(yield* personOf(yield* accounts.verify(token)), {
        id: me.id,
        name: "Paper Lantern",
      })
      const consents =
        yield* sql`SELECT about, version, language, withdrawn_at FROM consents ORDER BY about`
      assert.deepStrictEqual(
        consents.map((row) => ({ ...row })),
        [
          { about: "matching", version: 1, language: "uk", withdrawn_at: null },
          { about: "terms", version: 1, language: null, withdrawn_at: null },
        ],
      )
    }).pipe(Effect.scoped),
  )

  it.effect("deletes everything about someone under 18", () =>
    Effect.gen(function* () {
      const { accounts, signInWith, phoneProof, count, now } = yield* startAccounts()
      const { me, token } = yield* signInWith(yield* phoneProof(phoneOf(1)))
      const birthDate = turning(ADULT_AGE, 1, yield* now)
      assert.strictEqual(yield* reasonOf(accounts.setBirthDate(me, birthDate)), "tooYoung")
      for (const table of ["user", "session", "account", "profiles", "consents"]) {
        assert.strictEqual(yield* count(table), 0, table)
      }
      yield* Effect.flip(accounts.verify(token))
    }).pipe(Effect.scoped),
  )

  it.effect("lets someone in on their 18th birthday, and the date stays", () =>
    Effect.gen(function* () {
      const { accounts, signInWith, phoneProof, sql, now } = yield* startAccounts()
      const { me } = yield* signInWith(yield* phoneProof(phoneOf(1)))
      const today = turning(ADULT_AGE, 0, yield* now)
      const born = yield* accounts.setBirthDate(me, today)
      yield* accounts.setBirthDate(born, ADULT)
      assert.deepInclude((yield* sql`SELECT birth_date FROM profiles`)[0], { birth_date: today })
    }).pipe(Effect.scoped),
  )
})

describe("the number that every account needs", () => {
  const start = (settings?: Parameters<typeof startAccounts>[0]) =>
    Effect.gen(function* () {
      const all = yield* startAccounts(settings)
      const { accounts, signInWith } = all
      /** Someone who came with Google and has told us their date of birth. */
      const comes = Effect.fnUntraced(function* (email: string) {
        const guest = yield* signInWith(yield* testProof("google", email))
        return { ...guest, me: yield* accounts.setBirthDate(guest.me, ADULT) }
      })
      const finish = Effect.fnUntraced(function* (me: Me) {
        yield* accounts.setName(me, "Ania")
        const consent = { version: 1, language: "en" } as const
        return yield* accounts.setMatching(me, { sex: "woman", wantsToMeet: ["man"], consent })
      })
      return { ...all, comes, finish }
    })
  const withGoogle = { clientIds: { google: ["test"], apple: ["test"] }, isTestToken }

  it.effect("is asked after the date of birth, and nothing works without it", () =>
    Effect.gen(function* () {
      const { accounts, comes, finish, phoneProof, signInWith } = yield* start()
      const { me, token } = yield* comes("ania@example.com")
      assert.strictEqual(me.next, "phone")
      const skipped = yield* finish(me)
      assert.strictEqual(skipped.next, "phone")
      const refused = yield* Effect.flip(personOf(yield* accounts.verify(token)))
      assert.strictEqual(refused._tag, "SignUpUnfinished")

      const proof = yield* phoneProof(phoneOf(1))
      const wrong = { ...proof, code: proof.code === "000000" ? "000001" : "000000" }
      assert.strictEqual(yield* reasonOf(accounts.setPhone(me, wrong)), "wrongCode")
      assert.isNull((yield* accounts.setPhone(me, proof)).next)
      yield* personOf(yield* accounts.verify(token))
      yield* TestClock.adjust("1 minute")
      assert.strictEqual((yield* signInWith(yield* phoneProof(phoneOf(1)))).userId, me.id)
    }).pipe(Effect.scoped),
  )

  it.effect("opens its own account instead, which then has both logins", () =>
    Effect.gen(function* () {
      const { accounts, comes, count, finish, logins, phoneProof, signInWith } = yield* start()
      const ania = yield* signInWith(yield* phoneProof(phoneOf(1)))
      yield* finish(yield* accounts.setBirthDate(ania.me, ADULT))
      yield* TestClock.adjust("1 minute")

      const { me } = yield* comes("ania@example.com")
      const proof = yield* phoneProof(phoneOf(1))
      assert.strictEqual(yield* reasonOf(accounts.setPhone(me, proof)), "taken")
      // The same code, so nobody waits for a second one. After that it is used up.
      const other = yield* accounts.switchAccount(me, proof)
      assert.strictEqual(other.me.id, ania.userId)
      assert.isNull(other.me.next)
      assert.strictEqual(yield* reasonOf(accounts.signIn(proof)), "codeExpired")
      assert.strictEqual(yield* count("user"), 1)
      assert.deepStrictEqual(
        (yield* logins.list(ania.userId)).map((login) => login.kind),
        ["google", "phone"],
      )
      const google = yield* testProof("google", "ania@example.com")
      assert.strictEqual((yield* signInWith(google)).userId, ania.userId)
    }).pipe(Effect.scoped),
  )

  it.effect("never costs anyone a finished account", () =>
    Effect.gen(function* () {
      const { accounts, comes, count, finish, phoneProof, signInWith } = yield* start()
      yield* signInWith(yield* phoneProof(phoneOf(1)))
      const old = yield* finish((yield* comes("old@example.com")).me)
      yield* TestClock.adjust("1 minute")
      yield* accounts.switchAccount(old, yield* phoneProof(phoneOf(1)))
      assert.strictEqual(yield* count("user"), 2)
      const google = yield* testProof("google", "old@example.com")
      assert.strictEqual((yield* signInWith(google)).userId, old.id)
    }).pipe(Effect.scoped),
  )

  it.effect("can't be one that rests, or that was banned with an account", () =>
    Effect.gen(function* () {
      const { accounts, comes, finish, logins, phoneProof } = yield* start()
      const first = yield* comes("first@example.com")
      yield* finish(yield* accounts.setPhone(first.me, yield* phoneProof(phoneOf(1))))
      yield* TestClock.adjust("1 minute")
      yield* logins.confirm(first, {
        _tag: "OwnPhone",
        code: (yield* phoneProof(phoneOf(1))).code,
      })
      yield* logins.connect(first, yield* phoneProof(phoneOf(2)))

      const second = yield* comes("second@example.com")
      const tries = Effect.fnUntraced(function* (n: number) {
        yield* TestClock.adjust("1 minute")
        return yield* reasonOf(accounts.setPhone(second.me, yield* phoneProof(phoneOf(n))))
      })
      assert.strictEqual(yield* tries(1), "resting")
      // The number that was swapped for another just before counts too.
      yield* accounts.close(first.userId, newDecisionId())
      yield* TestClock.adjust("40 days")
      assert.strictEqual(yield* tries(1), "banned")
      yield* accounts.deleteAccount(first.userId)
      assert.strictEqual(yield* tries(2), "banned")
      yield* TestClock.adjust("40 days")
      assert.strictEqual(yield* tries(2), "banned")
    }).pipe(Effect.scoped),
  )

  it.effect("of the reviewers opens their account, and nobody's login is added to it", () =>
    Effect.gen(function* () {
      const phone = PhoneNumber.make("+48107654321")
      const reviewer = { phone, code: Redacted.make("482913") }
      const { accounts, codes, comes, count, logins } = yield* start({ ...withGoogle, reviewer })
      const { me } = yield* comes("reviewer@example.com")
      yield* codes.send(phone, "en", undefined)
      const proof = { _tag: "Phone", phone, code: "482913" } as const
      // Also when nobody has signed in with it before.
      assert.strictEqual(yield* reasonOf(accounts.setPhone(me, proof)), "taken")
      const demo = yield* accounts.switchAccount(me, proof)
      assert.strictEqual(yield* count("user"), 1)
      assert.deepStrictEqual(
        (yield* logins.list(demo.me.id)).map((login) => login.kind),
        ["phone"],
      )
    }).pipe(Effect.scoped),
  )

  it.effect("can be a test number, and its code decides here too", () =>
    Effect.gen(function* () {
      const { accounts, comes } = yield* start({ ...withGoogle, testNumbers: true })
      const phone = PhoneNumber.make("+48100000007")
      const proof = (code: string) => ({ _tag: "Phone", phone, code }) as const
      const { me } = yield* comes("ania@example.com")
      assert.strictEqual(yield* reasonOf(accounts.setPhone(me, proof("700005"))), "banned")
      assert.strictEqual(yield* reasonOf(accounts.setPhone(me, proof("700003"))), "resting")
      assert.strictEqual(yield* reasonOf(accounts.setPhone(me, proof("123456"))), "wrongCode")
      const closed = yield* accounts.setPhone(me, proof("700002"))
      assert.deepInclude(closed.decision, { measure: "closed" })
      const other = yield* comes("marek@example.com")
      assert.strictEqual(yield* reasonOf(accounts.setPhone(other.me, proof("700001"))), "taken")
      assert.isNull((yield* accounts.switchAccount(other.me, proof("700001"))).me.decision)
    }).pipe(Effect.scoped),
  )
})

it("counts a whole IPv6 network as one address", () => {
  assert.strictEqual(networkOf("83.12.4.1"), "83.12.4.1")
  assert.strictEqual(networkOf("2A02:a310:8000:1:aaaa::1"), "2a02:a310:8000:1")
  assert.strictEqual(networkOf("2a02:a310:8000:0001:1:2:3:4"), "2a02:a310:8000:1")
  assert.strictEqual(networkOf("2a02:a310::1"), "2a02:a310:0:0")
  assert.strictEqual(networkOf("::1"), "0:0:0:0")
})

describe("the face check", () => {
  it.effect("can wait, but nobody can act without it", () =>
    Effect.gen(function* () {
      const { accounts, signInWith, phoneProof, sql, now } = yield* startAccounts()
      const { token, me } = yield* signInWith(yield* phoneProof(phoneOf(1)))
      yield* accounts.setBirthDate(me, ADULT)
      yield* accounts.setName(me, "Ania")
      yield* accounts.setMatching(me, {
        sex: "woman",
        wantsToMeet: ["man"],
        consent: { version: 1, language: "pl" },
      })
      const tryToAct = Effect.flatMap(accounts.verify(token), checkedPersonOf)

      // Signed up and able to look around.
      assert.strictEqual((yield* Effect.flatMap(accounts.verify(token), personOf)).name, "Ania")
      assert.strictEqual((yield* Effect.flip(tryToAct))._tag, "FaceCheckNeeded")

      const passedAt = yield* now
      const passed = yield* accounts.passFaceCheck(me, { _tag: "OnPhone" })
      assert.deepStrictEqual(passed.faceCheck, { state: "passed", passedAt })
      assert.strictEqual((yield* tryToAct).name, "Ania")

      yield* TestClock.adjust("1 day")
      const asked = yield* accounts.askForFaceCheck(me.id)
      assert.deepStrictEqual(asked.faceCheck, { state: "neededAgain", passedAt })
      assert.strictEqual((yield* Effect.flip(tryToAct))._tag, "FaceCheckNeeded")

      const again = yield* accounts.passFaceCheck(me, { _tag: "OnPhone" })
      assert.deepStrictEqual(again.faceCheck, { state: "passed", passedAt: yield* now })
      assert.strictEqual((yield* tryToAct).name, "Ania")
      assert.deepStrictEqual(yield* sql`SELECT * FROM face_checks`, [
        {
          user_id: me.id,
          passed_at: yield* now,
          passed_with: "OnPhone",
          asked_again_at: null,
          app_proof: null,
        },
      ])
    }).pipe(Effect.scoped),
  )

  it.effect("does not replace the steps of sign-up", () =>
    Effect.gen(function* () {
      const { accounts, signInWith } = yield* startAccounts()
      const { token, me } = yield* signInWith(yield* testProof("google", "ania@example.com"))
      yield* accounts.passFaceCheck(me, { _tag: "OnPhone" })
      const refused = yield* Effect.flip(Effect.flatMap(accounts.verify(token), checkedPersonOf))
      assert.strictEqual(refused._tag, "SignUpUnfinished")
    }).pipe(Effect.scoped),
  )
})

it("a code's text is in the person's language and costs one price", () => {
  // Beyond the basic letters, one text holds only 70.
  const basic = /^[\w .:'-]*$/
  for (const language of Language.literals) {
    const text = codeText[language]("123456")
    assert.include(text, "123456")
    assert.isAtMost(text.length, basic.test(text) ? 160 : 70, language)
  }
  assert.match(codeText.pl("123456"), basic)
})
