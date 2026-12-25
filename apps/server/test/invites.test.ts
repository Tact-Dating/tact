import { assert, describe, it } from "@effect/vitest"
import {
  INVITE_FOR,
  INVITED_SHOWN,
  type InviteCode,
  inviteCodeIn,
  newInviteCode,
  spacedCode,
  type UserId,
} from "@tact/api"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { startFeed } from "./startFeed.ts"

/** Marek has a link, and others can join with it. */
const start = Effect.gen(function* () {
  const all = yield* startFeed
  const { invites, marek, sql } = all
  const codeOf = (id: UserId) =>
    Effect.map(invites.mine(id), ({ code }) => {
      assert.isNotNull(code)
      return code as InviteCode
    })
  /** The code comes in before the profile is finished, and `join` finishes it. */
  const joinWith = Effect.fnUntraced(function* (
    code: InviteCode,
    over?: Parameters<typeof all.join>[2],
  ) {
    const person = yield* all.join("woman", ["man"], over)
    yield* sql`UPDATE profiles SET set_up_at = NULL WHERE user_id = ${person.id}`
    yield* invites.use(person.id, code)
    yield* all.profiles.finish(person.id)
    return person
  })
  const waitingFor = (id: UserId) =>
    Effect.map(invites.waiting(id), (people) => people.map((person) => person.id))
  const inviterOf = (id: UserId) => Effect.map(invites.inviter(id), (person) => person?.id ?? null)
  return { ...all, code: yield* codeOf(marek.id), codeOf, inviterOf, joinWith, waitingFor }
})

describe("a code", () => {
  it("is found in what people paste, and a typo is noticed", () => {
    for (let i = 0; i < 200; i++) {
      const code = newInviteCode()
      for (const text of [
        code,
        spacedCode(code),
        ` ${spacedCode(code).toLowerCase()} `,
        `Join me on Tact.\nMy code: ${spacedCode(code)}.`,
        `https://example.com/i#${code}`,
      ])
        assert.strictEqual(inviteCodeIn(text), code)
      const at = i % 6
      const other = code[at] === "A" ? "B" : "A"
      assert.isNull(inviteCodeIn(code.slice(0, at) + other + code.slice(at + 1)))
    }
    for (const text of ["", "K7P", "hello there", "😀😀😀"]) assert.isNull(inviteCodeIn(text))
  })
})

describe("the own link", () => {
  it.effect("stays the same until it is switched off, old or full", () =>
    Effect.gen(function* () {
      const { code, codeOf, invites, marek, sql } = yield* start
      assert.strictEqual(yield* codeOf(marek.id), code)
      assert.deepEqual(yield* invites.set(marek.id, false), { code: null })
      assert.deepEqual(yield* invites.mine(marek.id), { code: null })
      const second = (yield* invites.set(marek.id, true)).code
      assert.isNotNull(second)
      assert.notStrictEqual(second, code)
      yield* TestClock.adjust("30 days")
      const third = yield* codeOf(marek.id)
      assert.notStrictEqual(third, second)
      yield* sql`UPDATE invites SET joined = ${INVITE_FOR}`
      assert.notStrictEqual(yield* codeOf(marek.id), third)
    }),
  )

  it.effect("connects nobody once it has ended", () =>
    Effect.gen(function* () {
      const { code, codeOf, invites, inviterOf, joinWith, marek, sql } = yield* start
      yield* sql`UPDATE invites SET joined = ${INVITE_FOR - 1}`
      assert.strictEqual(yield* inviterOf((yield* joinWith(code)).id), marek.id)
      assert.isNull(yield* inviterOf((yield* joinWith(code)).id))
      const next = yield* codeOf(marek.id)
      yield* invites.set(marek.id, false)
      assert.isNull(yield* inviterOf((yield* joinWith(next)).id))
      const { code: last } = yield* invites.set(marek.id, true)
      yield* TestClock.adjust("30 days")
      yield* joinWith(last as InviteCode)
      const found = yield* sql`SELECT 1 FROM invited`
      assert.lengthOf(found, 1)
    }),
  )
})

describe("joining with a link", () => {
  it.effect("shows who sent it, and a hello makes a match when it is answered", () =>
    Effect.gen(function* () {
      const { code, invites, inviterOf, joinWith, likes, marek, seenIn, waitingFor } = yield* start
      const ania = yield* joinWith(code)
      assert.strictEqual(yield* inviterOf(ania.id), marek.id)
      assert.deepEqual(yield* waitingFor(marek.id), [])
      assert.deepEqual(yield* seenIn(marek.id), [])
      assert.deepEqual(yield* seenIn(ania.id), [])
      // Marek doesn't know, so a changed app can't like her either.
      assert.isNull(yield* likes.like(marek, ania.id))

      yield* invites.answer(ania.id, marek.id, true)
      assert.isNull(yield* inviterOf(ania.id))
      assert.deepEqual(yield* waitingFor(marek.id), [ania.id])
      assert.deepEqual(yield* seenIn(marek.id), [])
      const match = yield* likes.like(marek, ania.id)
      assert.strictEqual(match?.peer.id, ania.id)
      assert.deepEqual(yield* waitingFor(marek.id), [])
    }),
  )

  it.effect("stays a secret for good if they want that", () =>
    Effect.gen(function* () {
      const { cleanUp, code, feeds, invites, inviterOf, joinWith, likes, marek, seenIn } =
        yield* start
      const ania = yield* joinWith(code)
      yield* invites.answer(ania.id, marek.id, false)
      yield* invites.answer(ania.id, marek.id, true)
      assert.isNull(yield* inviterOf(ania.id))
      assert.deepEqual(yield* invites.waiting(marek.id), [])
      yield* TestClock.adjust("60 days")
      yield* cleanUp.run
      for (const { id } of [marek, ania]) yield* feeds.wasHere(id)
      assert.deepEqual(yield* seenIn(marek.id), [])
      assert.deepEqual(yield* seenIn(ania.id), [])
      assert.isNull(yield* likes.like(marek, ania.id))
    }),
  )

  it.effect("waits for the face check, and for a photo that others can see", () =>
    Effect.gen(function* () {
      const { accounts, code, invites, inviterOf, joinWith, marek, sql, waitingFor } = yield* start
      const ania = yield* joinWith(code, { face: false })
      assert.isNull(yield* inviterOf(ania.id))
      yield* accounts.passFaceCheck(ania.me, { _tag: "OnPhone" })
      assert.strictEqual(yield* inviterOf(ania.id), marek.id)
      const ola = yield* joinWith(code)
      yield* sql`UPDATE photos SET state = 'checking' WHERE user_id = ${ola.id}`
      yield* invites.answer(ola.id, marek.id, true)
      assert.deepEqual(yield* waitingFor(marek.id), [])
      yield* sql`UPDATE photos SET state = 'shown' WHERE user_id = ${ola.id}`
      assert.deepEqual(yield* waitingFor(marek.id), [ola.id])
    }),
  )

  it.effect("counts once, only while joining, and not for guesses", () =>
    Effect.gen(function* () {
      const { code, codeOf, invites, inviterOf, join, marek, sql } = yield* start
      const piotr = yield* join("man", ["woman"])
      const ania = yield* join("woman", ["man"])
      yield* invites.use(ania.id, code)
      assert.isNull(yield* inviterOf(ania.id))

      yield* sql`UPDATE profiles SET set_up_at = NULL WHERE user_id = ${ania.id}`
      yield* invites.use(ania.id, yield* codeOf(ania.id))
      yield* invites.use(ania.id, code)
      yield* invites.use(ania.id, yield* codeOf(piotr.id))
      assert.strictEqual(yield* inviterOf(ania.id), marek.id)

      const guesser = yield* join("woman", ["man"])
      yield* sql`UPDATE profiles SET set_up_at = NULL WHERE user_id = ${guesser.id}`
      for (let i = 0; i < 10; i++) yield* invites.use(guesser.id, newInviteCode())
      yield* invites.use(guesser.id, code)
      assert.isNull(yield* inviterOf(guesser.id))
    }),
  )

  it.effect("shows nobody who hides, blocked them or was banned", () =>
    Effect.gen(function* () {
      const { blocks, code, feeds, invites, inviterOf, joinWith, marek, sql, waitingFor } =
        yield* start
      const ania = yield* joinWith(code)
      yield* feeds.setSeenBy(marek.id, "nobody")
      assert.isNull(yield* inviterOf(ania.id))
      yield* feeds.setSeenBy(marek.id, "withoutPhotos")
      const hiding = yield* invites.inviter(ania.id)
      assert.deepInclude(hiding, { hidesPhotos: true, photos: [] })
      yield* feeds.setSeenBy(marek.id, "everyone")

      yield* invites.answer(ania.id, marek.id, true)
      yield* blocks.add(marek.id, ania.id)
      assert.lengthOf(yield* blocks.list(marek.id), 1)
      assert.deepEqual(yield* waitingFor(marek.id), [])

      const ola = yield* joinWith(code)
      yield* blocks.add(ola.id, marek.id)
      assert.isNull(yield* inviterOf(ola.id))

      const ewa = yield* joinWith(code)
      yield* sql`UPDATE profiles SET closed_by = 'test' WHERE user_id = ${marek.id}`
      assert.isNull(yield* inviterOf(ewa.id))
    }),
  )
})

describe("opening a link with an account", () => {
  const startWithAccount = Effect.gen(function* () {
    const all = yield* start
    return { ...all, ania: yield* all.join("woman", ["man"]) }
  })

  it.effect("shows who sent it, and a hello waits for their heart", () =>
    Effect.gen(function* () {
      const { ania, code, invites, inviterOf, likes, marek, seenIn, sql, waitingFor } =
        yield* startWithAccount
      assert.deepEqual(yield* invites.open(ania.id, code), { _tag: "Inviter" })
      assert.strictEqual(yield* inviterOf(ania.id), marek.id)
      assert.deepEqual(yield* waitingFor(marek.id), [])
      // Nothing changes for either of them before the answer.
      assert.deepEqual(yield* seenIn(ania.id), [marek.id])

      assert.isTrue(yield* invites.answer(ania.id, marek.id, true))
      assert.deepEqual(yield* waitingFor(marek.id), [ania.id])
      assert.deepEqual(yield* invites.open(ania.id, code), { _tag: "SaidHello" })
      const match = yield* likes.like(marek, ania.id)
      if (match === null) return assert.fail("No match")
      assert.strictEqual(match.peer.id, ania.id)
      assert.deepEqual(yield* waitingFor(marek.id), [])
      yield* sql`INSERT INTO chats (id, person_a, name_a, person_b, name_b, created_at)
        VALUES (${match.id}, ${marek.id}, 'Marek', ${ania.id}, 'Ania', 0)`
      assert.deepEqual(yield* invites.open(ania.id, code), { _tag: "Chat", id: match.id })
      // The other way around too.
      const hers = yield* invites.open(marek.id, (yield* invites.mine(ania.id)).code as InviteCode)
      assert.deepEqual(hers, { _tag: "Chat", id: match.id })
    }),
  )

  it.effect("makes a match at once with someone who liked them before", () =>
    Effect.gen(function* () {
      const { ania, code, invites, likes, marek, seenIn } = yield* startWithAccount
      assert.deepEqual(yield* seenIn(marek.id), [ania.id])
      assert.isNull(yield* likes.like(marek, ania.id))
      yield* invites.open(ania.id, code)
      yield* invites.answer(ania.id, marek.id, true)
      assert.strictEqual((yield* likes.like(ania, marek.id))?.peer.id, marek.id)
    }),
  )

  it.effect("knows the own link, however old or full it is", () =>
    Effect.gen(function* () {
      const { code, invites, inviterOf, marek, sql } = yield* start
      yield* sql`UPDATE invites SET joined = ${INVITE_FOR}`
      yield* TestClock.adjust("31 days")
      for (let i = 0; i < 12; i++)
        assert.deepEqual(yield* invites.open(marek.id, code), { _tag: "Own" })
      assert.isNull(yield* inviterOf(marek.id))
    }),
  )

  it.effect("changes nothing if they keep it to themselves, and they can open it again", () =>
    Effect.gen(function* () {
      const { ania, code, invites, inviterOf, marek, seenIn, sql, waitingFor } =
        yield* startWithAccount
      yield* invites.open(ania.id, code)
      assert.isFalse(yield* invites.answer(ania.id, marek.id, false))
      assert.isNull(yield* inviterOf(ania.id))
      assert.deepEqual(yield* waitingFor(marek.id), [])
      assert.deepEqual(yield* seenIn(marek.id), [ania.id])
      assert.deepEqual(yield* invites.open(ania.id, code), { _tag: "Inviter" })
      yield* invites.answer(ania.id, marek.id, true)
      assert.deepEqual(yield* waitingFor(marek.id), [ania.id])
      // One person counts once.
      assert.deepEqual(yield* sql`SELECT joined FROM invites WHERE user_id = ${marek.id}`, [
        { joined: 1 },
      ])
    }),
  )

  it.effect("lets nobody say hello again after they were let go", () =>
    Effect.gen(function* () {
      const { ania, cleanUp, code, count, invites, marek, waitingFor } = yield* startWithAccount
      yield* invites.open(ania.id, code)
      yield* invites.answer(ania.id, marek.id, true)
      yield* invites.dismiss(marek.id, ania.id)
      assert.deepEqual(yield* invites.open(ania.id, code), { _tag: "SaidHello" })
      assert.deepEqual(yield* waitingFor(marek.id), [])
      yield* TestClock.adjust("30 days")
      yield* cleanUp.run
      assert.strictEqual(yield* count("invited"), 0)
    }),
  )

  it.effect("can wait for answers to several people, the newest first", () =>
    Effect.gen(function* () {
      const { ania, cleanUp, code, codeOf, count, invites, inviterOf, join, marek } =
        yield* startWithAccount
      const piotr = yield* join("man", ["woman"])
      yield* invites.open(ania.id, code)
      yield* TestClock.adjust("1 second")
      yield* invites.open(ania.id, yield* codeOf(piotr.id))
      assert.strictEqual(yield* inviterOf(ania.id), piotr.id)
      yield* invites.answer(ania.id, piotr.id, true)
      assert.strictEqual(yield* inviterOf(ania.id), marek.id)
      yield* TestClock.adjust("30 days")
      yield* cleanUp.run
      assert.strictEqual(yield* count("invited"), 0)
    }),
  )

  it.effect("says the same for every link that connects nobody", () =>
    Effect.gen(function* () {
      const { ania, blocks, code, feeds, invites, inviterOf, marek, sql } = yield* startWithAccount
      const isNobody = (code: InviteCode) =>
        Effect.map(invites.open(ania.id, code), ({ _tag }) => assert.strictEqual(_tag, "Nobody"))
      yield* isNobody(newInviteCode())
      yield* feeds.setSeenBy(marek.id, "nobody")
      yield* isNobody(code)
      yield* feeds.setSeenBy(marek.id, "everyone")
      const [a, b] = [ania.id, marek.id].sort()
      yield* sql`INSERT INTO matches (person_a, person_b, chat_id, matched_at, opened_at, rests_until)
        VALUES (${a}, ${b}, 'ended', 0, 0, ${Number.MAX_SAFE_INTEGER})`
      yield* isNobody(code)
      yield* sql`DELETE FROM matches`
      yield* sql`UPDATE profiles SET closed_by = 'test' WHERE user_id = ${marek.id}`
      yield* isNobody(code)
      yield* sql`UPDATE profiles SET closed_by = NULL WHERE user_id = ${marek.id}`
      yield* invites.open(ania.id, code)
      yield* blocks.add(ania.id, marek.id)
      yield* isNobody(code)
      assert.isNull(yield* inviterOf(ania.id))
      yield* blocks.remove(ania.id, marek.id)
      yield* TestClock.adjust("30 days")
      yield* isNobody(code)
    }),
  )

  it.effect("stops guessing for a day", () =>
    Effect.gen(function* () {
      const { ania, code, invites } = yield* startWithAccount
      for (let i = 0; i < 10; i++) yield* invites.open(ania.id, newInviteCode())
      assert.deepEqual(yield* invites.open(ania.id, code), { _tag: "Nobody" })
      yield* TestClock.adjust("1 day")
      assert.deepEqual(yield* invites.open(ania.id, code), { _tag: "Inviter" })
    }),
  )

  it.effect("asks whoever hides to show themselves before a hello", () =>
    Effect.gen(function* () {
      const { ania, code, feeds, invites, inviterOf, marek } = yield* startWithAccount
      yield* feeds.setSeenBy(ania.id, "nobody")
      yield* invites.open(ania.id, code)
      const refused = yield* Effect.flip(invites.answer(ania.id, marek.id, true))
      assert.strictEqual(refused.reason, "hidden")
      assert.strictEqual(yield* inviterOf(ania.id), marek.id)
    }),
  )
})

describe("those who say hello", () => {
  it.effect("are shown a few at a time, and can be let go", () =>
    Effect.gen(function* () {
      const { code, invites, joinWith, marek, seenIn, waitingFor } = yield* start
      const joined: Array<UserId> = []
      const idOf = (from: UserId, to: UserId) =>
        Effect.map(invites.person(from, to), (person) => person?.id ?? null)
      for (let i = 0; i <= INVITED_SHOWN; i++) {
        const { id } = yield* joinWith(code)
        assert.strictEqual(yield* idOf(id, marek.id), marek.id)
        assert.isNull(yield* idOf(marek.id, id))
        yield* TestClock.adjust("1 second")
        yield* invites.answer(id, marek.id, true)
        joined.push(id)
      }
      assert.deepEqual(yield* waitingFor(marek.id), joined.slice(0, INVITED_SHOWN))
      assert.strictEqual(yield* idOf(marek.id, joined[0] as UserId), joined[0])
      const [first, second] = joined as [UserId, UserId]
      // Nobody else can let them go.
      yield* invites.dismiss(second, first)
      yield* invites.dismiss(marek.id, first)
      assert.deepEqual(yield* waitingFor(marek.id), joined.slice(1))
      // From now on they are like anyone else.
      assert.deepEqual(yield* seenIn(marek.id), [first])
    }),
  )

  it.effect("are forgotten together with their like", () =>
    Effect.gen(function* () {
      const { cleanUp, code, count, invites, joinWith, marek, waitingFor } = yield* start
      const ania = yield* joinWith(code)
      yield* invites.answer(ania.id, marek.id, true)
      yield* TestClock.adjust("29 days")
      yield* cleanUp.run
      assert.deepEqual(yield* waitingFor(marek.id), [ania.id])
      yield* TestClock.adjust("1 day")
      yield* cleanUp.run
      assert.strictEqual(yield* count("invited"), 0)
    }),
  )
})
