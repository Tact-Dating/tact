import { assert, describe, it } from "@effect/vitest"
import { MessageId, squareOf } from "@tact/api"
import { Context, Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import { ChatDirectory } from "../src/chat/ChatDirectory.ts"
import { newChatId, newUserId } from "../src/region.ts"
import { startFeed } from "./startFeed.ts"

/** Marek and Ania, who are not in each other's feed. */
const start = Effect.gen(function* () {
  const all = yield* startFeed
  const directory = Context.get(
    yield* Layer.build(
      ChatDirectory.layer.pipe(Layer.provide(Layer.succeed(SqlClient.SqlClient, all.sql))),
    ),
    ChatDirectory,
  )
  const ania = yield* all.join("woman", ["woman"])
  const { marek, feeds } = all
  const openChat = Effect.fnUntraced(function* (noted = false) {
    const id = newChatId()
    const note = { id: MessageId.make(crypto.randomUUID()), from: marek.id, text: "hello?" }
    const chat = { id, people: [ania, marek] as const, ...(noted && { note }) }
    yield* directory.add(chat, yield* all.now, (yield* all.now) + 60_000)
    return id
  })
  /** What the call answers. */
  const look = Effect.fnUntraced(function* (from = marek.id, to = ania.id) {
    const chat = yield* directory.openWith(from, to)
    return chat === null ? null : yield* feeds.person(from, to, chat)
  })
  return { ...all, ania, directory, look, openChat }
})

describe("the profile behind a chat", () => {
  it.effect("is there for the two people of an open chat only", () =>
    Effect.gen(function* () {
      const { ania, directory, look, marek, openChat } = yield* start
      assert.isNull(yield* look())
      const id = yield* openChat()
      const person = yield* look()
      assert.deepInclude(person, { id: ania.id, hidesPhotos: false, online: true })
      assert.lengthOf(person?.photos ?? [], 1)
      assert.strictEqual((yield* look(ania.id, marek.id))?.id, marek.id)
      assert.isNull(yield* look(newUserId(), ania.id))
      assert.isNull(yield* look(marek.id, newUserId()))

      yield* directory.leave(id, ania.id, (yield* directory.listFor(marek.id))[0]?.endsAt ?? 0)
      assert.lengthOf(yield* directory.listFor(marek.id), 1)
      assert.isNull(yield* look())
      assert.isNull(yield* look(ania.id, marek.id))
    }),
  )

  it.effect("goes away with the end of the chat, and stays for a kept one", () =>
    Effect.gen(function* () {
      const { directory, look, openChat } = yield* start
      const id = yield* openChat()
      yield* TestClock.adjust("1 minute")
      assert.isNull(yield* look())
      yield* directory.keep(id)
      assert.isNotNull(yield* look())
      // They have not been here for long, which doesn't matter in a chat.
      yield* TestClock.adjust("20 days")
      assert.isFalse((yield* look())?.online)
    }),
  )

  it.effect("goes away with a block, in both directions", () =>
    Effect.gen(function* () {
      const { ania, blocks, look, marek, openChat } = yield* start
      yield* openChat()
      yield* blocks.add(ania.id, marek.id)
      assert.isNull(yield* look())
      assert.isNull(yield* look(ania.id, marek.id))
    }),
  )

  it.effect("is hidden without the consent or while a face check is owed", () =>
    Effect.gen(function* () {
      const { accounts, ania, look, openChat, sql } = yield* start
      yield* openChat()
      yield* sql`UPDATE face_checks SET asked_again_at = 1 WHERE user_id = ${ania.id}`
      assert.isNull(yield* look())
      yield* sql`UPDATE face_checks SET asked_again_at = NULL WHERE user_id = ${ania.id}`
      assert.isNotNull(yield* look())
      yield* accounts.withdrawConsent(yield* accounts.look(ania.id))
      assert.isNull(yield* look())
    }),
  )

  it.effect("shows hidden photos after a match, but not for a note without an answer", () =>
    Effect.gen(function* () {
      const { ania, directory, feeds, look, marek, openChat } = yield* start
      yield* feeds.setSeenBy(ania.id, "withoutPhotos")
      const id = yield* openChat(true)
      assert.deepInclude(yield* look(), { photos: [], video: null, hidesPhotos: true })
      assert.lengthOf((yield* look(ania.id, marek.id))?.photos ?? [], 1)
      yield* directory.answer(id)
      const answered = yield* look()
      assert.isFalse(answered?.hidesPhotos)
      assert.lengthOf(answered?.photos ?? [], 1)
    }),
  )

  it.effect("says nothing about where someone is who hides from everyone", () =>
    Effect.gen(function* () {
      const { ania, feeds, look, marek, openChat } = yield* start
      yield* openChat()
      for (const { id } of [ania, marek]) yield* feeds.setSquare(id, squareOf(52.2297, 21.0122))
      assert.deepInclude(yield* look(), { distance: 1, online: true })
      yield* feeds.setSeenBy(ania.id, "nobody")
      const hidden = yield* look()
      assert.deepInclude(hidden, { distance: null, online: false, hidesPhotos: false })
      assert.lengthOf(hidden?.photos ?? [], 1)
    }),
  )
})
