import { assert, describe, it } from "@effect/vitest"
import { Language } from "@tact/api"
import { Duration, Effect, Ref } from "effect"
import { TestClock } from "effect/testing"
import { deletionText } from "../src/accounts/deletionText.ts"
import { testProof } from "../src/dev/testProof.ts"
import {
  DELETION_CODE_WORKS_FOR,
  NEXT_DELETION_CODE_AFTER,
} from "../src/safety/EmailedDeletions.ts"
import { phoneOf } from "./startAccounts.ts"
import { startFeed } from "./startFeed.ts"

/** Ania asks by email, and Ola is the moderator. */
const start = Effect.gen(function* () {
  const all = yield* startFeed
  const ania = yield* all.join("woman", ["man"])
  const phone = phoneOf(2)
  const { emailedDeletions, moderation, sql } = all
  const send = (typed: string = phone) => emailedDeletions.sendCode("Ola", typed, "en")
  const remove = (code: string, typed: string = phone) =>
    emailedDeletions.deleteWith("Ola", typed, code)
  const isThere = sql`SELECT 1 FROM "user" WHERE id = ${ania.id}`.pipe(
    Effect.map((rows) => rows.length === 1),
  )
  const did = Effect.map(moderation.log(null), (log) =>
    log.map((each) => [each.moderator, each.did, each.about, each.outcome]),
  )
  const code = Effect.map(all.lastCode, (found) => found ?? "")
  return { ...all, ania, phone, send, remove, isThere, did, code }
})
const other = (code: string) => (code === "123456" ? "654321" : "123456")

describe("deleting an account after an email", () => {
  it.effect("needs the code from the phone of the account, which the moderator never sees", () =>
    Effect.gen(function* () {
      const { ania, code, did, isThere, pictures, remove, send, texts, marek, count } = yield* start
      assert.deepStrictEqual(yield* send("500 000 002"), { result: "texted", code: null })
      const text = (yield* Ref.get(texts)).at(-1)
      assert.strictEqual(text?.to, phoneOf(2))
      const right = yield* code
      assert.strictEqual(yield* remove(other(right)), "wrongCode")
      assert.strictEqual(yield* remove(right, phoneOf(1)), "codeExpired")
      assert.isTrue(yield* isThere)

      const before = pictures.size
      assert.strictEqual(yield* remove(right, "+48 500 000 002"), "deleted")
      assert.isFalse(yield* isThere)
      assert.isBelow(pictures.size, before)
      assert.strictEqual(yield* count("deletion_codes"), 0)
      assert.strictEqual(yield* count("user"), 1)
      assert.strictEqual(yield* remove(right), "nobody")
      assert.deepStrictEqual(yield* did, [
        ["Ola", "deletedAccount", ania.id, "phone"],
        ["Ola", "sentDeletionCode", ania.id, "phone"],
      ])
      assert.notStrictEqual(marek.id, ania.id)
    }).pipe(Effect.scoped),
  )

  it.effect("works with the mailbox of Google or Apple for who has lost the number", () =>
    Effect.gen(function* () {
      const { accounts, isThere, logins, phone, phoneProof, remove, send, signInWith, texts } =
        yield* start
      yield* TestClock.adjust("1 minute")
      const me = yield* signInWith(yield* phoneProof(phone))
      yield* TestClock.adjust("1 minute")
      const { code } = yield* phoneProof(phone)
      yield* logins.confirm(me, { _tag: "OwnPhone", code })
      yield* logins.connect(me, yield* testProof("google", "ania@example.com"))
      yield* accounts.verify(me.token)
      const before = (yield* Ref.get(texts)).length

      const sent = yield* send(" Ania@Example.com ")
      assert.strictEqual(sent.result, "email")
      assert.strictEqual((yield* Ref.get(texts)).length, before)
      const right = sent.code ?? ""
      assert.match(right, /^\d{6}$/)
      // It was sent to the mailbox, so it says nothing about the phone.
      assert.strictEqual(yield* remove(right), "wrongCode")
      assert.strictEqual(yield* remove(right, "ania@example.com"), "deleted")
      assert.isFalse(yield* isThere)
    }).pipe(Effect.scoped),
  )

  it.effect("finds nobody for what no account signs in with", () =>
    Effect.gen(function* () {
      const { did, send, texts } = yield* start
      const before = (yield* Ref.get(texts)).length
      assert.strictEqual((yield* send(phoneOf(9))).result, "nobody")
      assert.strictEqual((yield* send("nobody@example.com")).result, "nobody")
      assert.strictEqual((yield* send("Ania Nowak")).result, "unreadable")
      assert.strictEqual((yield* Ref.get(texts)).length, before)
      assert.deepStrictEqual(yield* did, [])
    }).pipe(Effect.scoped),
  )

  it.effect("stops after five tries, and a new code begins anew", () =>
    Effect.gen(function* () {
      const { code, isThere, remove, send } = yield* start
      yield* send()
      const first = yield* code
      for (let n = 0; n < 5; n++) assert.strictEqual(yield* remove(other(first)), "wrongCode")
      assert.strictEqual(yield* remove(first), "codeExpired")
      assert.strictEqual((yield* send()).result, "tooSoon")
      yield* TestClock.adjust(NEXT_DELETION_CODE_AFTER)
      assert.strictEqual((yield* send()).result, "texted")
      const second = yield* code
      if (first !== second) assert.strictEqual(yield* remove(first), "wrongCode")
      assert.isTrue(yield* isThere)
      assert.strictEqual(yield* remove(second), "deleted")
    }).pipe(Effect.scoped),
  )

  it.effect("works for a week, and then the code is deleted", () =>
    Effect.gen(function* () {
      const { cleanUp, code, count, isThere, remove, send } = yield* start
      yield* send()
      yield* TestClock.adjust(Duration.subtract(DELETION_CODE_WORKS_FOR, Duration.seconds(1)))
      assert.strictEqual(yield* remove(other(yield* code)), "wrongCode")
      yield* TestClock.adjust("1 second")
      assert.strictEqual(yield* remove(yield* code), "codeExpired")
      yield* cleanUp.run
      assert.strictEqual(yield* count("deletion_codes"), 0)
      assert.isTrue(yield* isThere)
    }).pipe(Effect.scoped),
  )

  it.effect("says when the text could not be sent, and can try again at once", () =>
    Effect.gen(function* () {
      const { did, send, textsDown } = yield* start
      yield* Ref.set(textsDown, true)
      assert.strictEqual((yield* send()).result, "notSent")
      assert.deepStrictEqual(yield* did, [])
      yield* Ref.set(textsDown, false)
      assert.strictEqual((yield* send()).result, "texted")
    }).pipe(Effect.scoped),
  )

  it("costs one text in plain letters and two in Cyrillic", () => {
    for (const language of Language.literals) {
      const text = deletionText[language]("123456")
      assert.include(text, "123456")
      const isPlain = /^[\x20-\x7eäöüß]*$/.test(text)
      assert.isAtMost(text.length, isPlain ? 160 : 134, language)
      if (language === "pl" || language === "de") assert.isTrue(isPlain)
    }
  })
})
