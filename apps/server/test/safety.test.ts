import { assert, describe, it } from "@effect/vitest"
import { MessageId, UserId } from "@tact/api"
import { Context, Effect, Layer, Ref } from "effect"
import { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import { ChatDirectory } from "../src/chat/ChatDirectory.ts"
import { newChatId, newUserId } from "../src/region.ts"
import { startFeed } from "./startFeed.ts"

const start = Effect.gen(function* () {
  const all = yield* startFeed
  const directory = Context.get(
    yield* Layer.build(
      ChatDirectory.layer.pipe(Layer.provide(Layer.succeed(SqlClient.SqlClient, all.sql))),
    ),
    ChatDirectory,
  )
  const ania = yield* all.join("woman", ["man"])
  /** Puts a chat between Marek and Ania on the list. */
  const openChat = Effect.gen(function* () {
    const id = newChatId()
    yield* directory.add({ id, people: [ania, all.marek] }, yield* all.now, (yield* all.now) + 1000)
    return id
  })
  const reports = all.sql`SELECT * FROM reports ORDER BY reported_at`
  return { ...all, ania, directory, openChat, stored: reports }
})

describe("blocking", () => {
  it.effect("hides both from each other, and Unblock takes that back", () =>
    Effect.gen(function* () {
      const { ania, blocks, marek, seenIn } = yield* start
      assert.deepStrictEqual(yield* seenIn(marek.id), [ania.id])
      yield* seenIn(ania.id)
      yield* blocks.add(marek.id, ania.id)
      assert.deepStrictEqual(yield* seenIn(marek.id), [])
      assert.deepStrictEqual(yield* seenIn(ania.id), [])
      assert.deepStrictEqual(yield* blocks.list(ania.id), [])
      yield* blocks.remove(ania.id, marek.id)
      assert.deepStrictEqual(yield* seenIn(ania.id), [])
      yield* blocks.remove(marek.id, ania.id)
      assert.deepStrictEqual(yield* seenIn(marek.id), [ania.id])
      assert.deepStrictEqual(yield* seenIn(ania.id), [marek.id])
    }),
  )

  it.effect("forgets the likes between them, and lets no new ones through", () =>
    Effect.gen(function* () {
      const { ania, blocks, count, likes, marek, opened, seenIn } = yield* start
      yield* seenIn(marek.id)
      yield* seenIn(ania.id)
      yield* likes.like(ania, marek.id)
      yield* blocks.add(marek.id, ania.id)
      assert.strictEqual(yield* count("likes"), 0)
      // Still on the screen of the other phone.
      assert.isNull(yield* likes.like(ania, marek.id))
      assert.strictEqual(yield* count("likes"), 0)
      yield* blocks.remove(marek.id, ania.id)
      assert.isNull(yield* likes.like(marek, ania.id))
      assert.strictEqual(opened.size, 0)
    }),
  )

  it.effect("brings nobody else on the same day", () =>
    Effect.gen(function* () {
      const { blocks, marek, seenIn, women } = yield* start
      yield* women(12)
      const [first] = yield* seenIn(marek.id)
      yield* blocks.add(marek.id, first as UserId)
      assert.lengthOf(yield* seenIn(marek.id), 9)
    }),
  )

  it.effect("shows a name only after a chat, and a photo only to who could see it", () =>
    Effect.gen(function* () {
      const { ania, blocks, feeds, join, marek, openChat, seenIn } = yield* start
      const ola = yield* join("woman", ["man"])
      yield* seenIn(marek.id)
      yield* openChat
      yield* blocks.add(marek.id, ania.id)
      yield* TestClock.adjust("1 second")
      yield* blocks.add(marek.id, ola.id)
      for (const { id } of [ania, ola]) yield* feeds.setSeenBy(id, "withoutPhotos")
      const list = yield* blocks.list(marek.id)
      assert.deepStrictEqual(
        list.map(({ id, name, photo }) => [id, name, photo !== null]),
        [
          [ola.id, null, false],
          [ania.id, "Ania", true],
        ],
      )
    }),
  )

  it.effect("lets no diamond through, and doesn't take it", () =>
    Effect.gen(function* () {
      const { ania, blocks, likes, marek, opened, purse, seenIn } = yield* start
      for (const { id } of [ania, marek]) {
        yield* seenIn(id)
        yield* purse.buy(id, { _tag: "StandIn", id: crypto.randomUUID(), pack: "diamonds5" })
      }
      yield* blocks.add(marek.id, ania.id)
      const note = { id: MessageId.make(crypto.randomUUID()), text: "hello?" }
      for (const [from, to] of [
        [ania, marek],
        [marek, ania],
      ] as const) {
        const refused = yield* Effect.flip(likes.sendNote(from, to.id, note))
        assert.strictEqual(refused.reason, "notPossible")
        assert.strictEqual((yield* purse.look(from.id)).balance, 5)
      }
      assert.strictEqual(opened.size, 0)
    }),
  )

  it.effect("shows no hidden photo to someone whose note was never answered", () =>
    Effect.gen(function* () {
      const { ania, blocks, directory, feeds, marek, now, seenIn } = yield* start
      yield* seenIn(marek.id)
      yield* feeds.setSeenBy(ania.id, "withoutPhotos")
      const note = { id: MessageId.make(crypto.randomUUID()), from: marek.id, text: "hello?" }
      const chat = { id: newChatId(), people: [ania, marek], note } as const
      yield* directory.add(chat, yield* now, (yield* now) + 1000)
      yield* blocks.add(marek.id, ania.id)
      const [first] = yield* blocks.list(marek.id)
      assert.deepInclude(first, { id: ania.id, name: null, photo: null })
    }),
  )

  it.effect("ends the chat for both, also when it could not be reached at the time", () =>
    Effect.gen(function* () {
      const { ania, blocks, directory, marek, openChat, toldAbout } = yield* start
      const id = yield* openChat
      const people = [ania, marek] as const
      assert.lengthOf(yield* directory.listFor(marek.id), 1)
      yield* blocks.add(ania.id, marek.id)
      assert.deepStrictEqual(toldAbout, [[ania.id, marek.id]])
      assert.strictEqual(yield* directory.standingOf(people), "gone")
      assert.deepStrictEqual(yield* directory.leftBehind, [id])
      for (const each of people) assert.deepStrictEqual(yield* directory.listFor(each.id), [])
      assert.deepStrictEqual(yield* directory.idsFor(ania.id, marek.id), [id])
      assert.deepStrictEqual(yield* directory.idsFor(ania.id, newUserId()), [])
    }),
  )

  it.effect("does nothing about someone they never met, and goes with the account", () =>
    Effect.gen(function* () {
      const { accounts, ania, blocks, count, marek, reports, seenIn } = yield* start
      yield* blocks.add(marek.id, ania.id)
      yield* reports.add(marek.id, { about: ania.id, reason: "other", note: "" })
      yield* blocks.add(marek.id, UserId.make(newUserId()))
      for (const table of ["blocks", "reports"]) assert.strictEqual(yield* count(table), 0)
      yield* seenIn(marek.id)
      yield* blocks.add(marek.id, ania.id)
      yield* accounts.deleteAccount(ania.id)
      assert.strictEqual(yield* count("blocks"), 0)
    }),
  )
})

describe("reporting", () => {
  it.effect("keeps the profile and the chat, blocks, and is sent only once", () =>
    Effect.gen(function* () {
      const { accounts, ania, blocks, marek, openChat, reports, said, stored } = yield* start
      yield* openChat
      const message = {
        id: MessageId.make(crypto.randomUUID()),
        seq: 1,
        from: ania.id,
        text: "Send me money",
        photo: null,
        clip: null,
        sentAt: 1,
      }
      yield* Ref.set(said, { messages: [message], dates: [] })
      const report = { about: ania.id, reason: "money", note: " Twice " } as const
      yield* reports.add(marek.id, report)
      // The phone did not hear back. The chat is gone by now.
      yield* Ref.set(said, { messages: [], dates: [] })
      yield* reports.add(marek.id, report)
      assert.lengthOf(yield* blocks.list(marek.id), 1)

      // Nobody gets rid of a report by leaving.
      yield* accounts.deleteAccount(ania.id)
      const rows = yield* stored
      assert.lengthOf(rows, 1)
      const { profile, messages, ...row } = rows[0] as Record<string, string>
      assert.deepInclude(row, { from_id: marek.id, reason: "money", note: "Twice" })
      assert.deepStrictEqual(JSON.parse(messages as string), [message])
      assert.deepInclude(JSON.parse(profile as string), { name: "Ania" })
      for (const secret of ["1995-04-23", "wantsToMeet"]) assert.notInclude(profile, secret)
    }),
  )

  it.effect("keeps the newest messages of a chat that is too long for one row", () =>
    Effect.gen(function* () {
      const { ania, blocks, marek, openChat, reports, said, stored } = yield* start
      yield* openChat
      const messages = Array.from({ length: 200 }, (_, at) => ({
        id: MessageId.make(crypto.randomUUID()),
        seq: at + 1,
        from: ania.id,
        // Two bytes for each letter.
        text: "ї".repeat(8000),
        photo: null,
        clip: null,
        sentAt: at,
      }))
      yield* Ref.set(said, { messages, dates: [] })
      yield* reports.add(marek.id, { about: ania.id, reason: "other", note: "" })
      const [row] = yield* stored
      const kept = String(row?.messages)
      assert.isBelow(new TextEncoder().encode(kept).length, 1_000_100)
      const numbers = (JSON.parse(kept) as typeof messages).map(({ seq }) => seq)
      assert.isAbove(numbers.length, 50)
      assert.deepStrictEqual(
        numbers,
        messages.slice(-numbers.length).map(({ seq }) => seq),
      )
      assert.lengthOf(yield* blocks.list(marek.id), 1)
    }),
  )
})

describe("after a chat has ended", () => {
  it.effect("both can still report each other, but only once, and without what was said", () =>
    Effect.gen(function* () {
      const { ania, blocks, directory, marek, openChat, reports, stored } = yield* start
      const id = yield* openChat
      assert.deepStrictEqual(yield* directory.endedFor(marek.id), [])
      yield* directory.remove(id)
      // The chat can ask again when it did not hear back.
      yield* directory.remove(id)
      const [ended] = yield* directory.endedFor(marek.id)
      assert.deepInclude(ended, { id: ania.id, name: "Ania" })
      assert.lengthOf(yield* directory.endedFor(ania.id), 1)

      yield* reports.add(marek.id, { about: ania.id, reason: "threats", note: "Before she left" })
      assert.deepInclude((yield* stored)[0], { about_id: ania.id, messages: "[]" })
      assert.deepStrictEqual(yield* directory.endedFor(marek.id), [])
      const [blocked] = yield* blocks.list(marek.id)
      assert.deepInclude(blocked, { id: ania.id, name: "Ania" })
      // Ania sees no difference.
      assert.lengthOf(yield* directory.endedFor(ania.id), 1)
    }),
  )

  it.effect("also when the other person blocked them first", () =>
    Effect.gen(function* () {
      const { ania, blocks, directory, marek, openChat, reports, stored } = yield* start
      const id = yield* openChat
      yield* blocks.add(ania.id, marek.id)
      yield* directory.remove(id)
      assert.lengthOf(yield* directory.endedFor(marek.id), 1)
      yield* reports.add(marek.id, { about: ania.id, reason: "threats", note: "" })
      assert.lengthOf(yield* stored, 1)
    }),
  )

  it.effect("whoever said goodbye can do it at once, the other one after reading it", () =>
    Effect.gen(function* () {
      const { ania, directory, marek, now, openChat } = yield* start
      const id = yield* openChat
      yield* directory.leave(id, ania.id, (yield* now) + 1000)
      assert.lengthOf(yield* directory.endedFor(ania.id), 1)
      assert.lengthOf(yield* directory.endedFor(marek.id), 0)
      yield* directory.remove(id)
      assert.lengthOf(yield* directory.endedFor(marek.id), 1)
      // They have met again.
      yield* openChat
      for (const { id } of [ania, marek]) assert.lengthOf(yield* directory.endedFor(id), 0)
    }),
  )

  it.effect("for 90 days, and not when the account is gone", () =>
    Effect.gen(function* () {
      const { accounts, ania, count, directory, marek, openChat } = yield* start
      yield* directory.remove(yield* openChat)
      yield* TestClock.adjust("89 days")
      yield* directory.forgetOld
      assert.lengthOf(yield* directory.endedFor(marek.id), 1)
      yield* TestClock.adjust("1 day")
      assert.lengthOf(yield* directory.endedFor(marek.id), 0)
      yield* directory.forgetOld
      assert.strictEqual(yield* count("ended_chats"), 0)

      const id = yield* openChat
      yield* directory.remove(id)
      const next = yield* openChat
      yield* accounts.deleteAccount(ania.id)
      yield* directory.remove(next)
      assert.strictEqual(yield* count("ended_chats"), 0)
    }),
  )

  it.effect("no hidden photo comes out when a note was never answered", () =>
    Effect.gen(function* () {
      const { ania, blocks, directory, feeds, marek, now } = yield* start
      yield* feeds.setSeenBy(ania.id, "withoutPhotos")
      const note = { id: MessageId.make(crypto.randomUUID()), from: marek.id, text: "hello?" }
      const chat = { id: newChatId(), people: [ania, marek], note } as const
      yield* directory.add(chat, yield* now, (yield* now) + 1000)
      yield* directory.remove(chat.id)
      yield* blocks.add(marek.id, ania.id)
      const [first] = yield* blocks.list(marek.id)
      assert.deepInclude(first, { id: ania.id, name: null, photo: null })
    }),
  )
})
