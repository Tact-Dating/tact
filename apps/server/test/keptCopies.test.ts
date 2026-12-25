import { assert, describe, it } from "@effect/vitest"
import { ChatId, MessageId, PhotoId } from "@tact/api"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { newChatId, newDecisionId } from "../src/region.ts"
import { phoneOf } from "./startAccounts.ts"
import { startFeed } from "./startFeed.ts"

const photo = new Uint8Array([1, 2, 3])
const circle = new Uint8Array(3000).fill(7)

/** Marek and Ania talked, and the chat has ended. They have the first two phone numbers. */
const start = Effect.gen(function* () {
  const all = yield* startFeed
  const { copies, kept, marek, moderation, now, photos, seenIn } = all
  const ania = yield* all.join("woman", ["man"])
  yield* seenIn(marek.id)
  const people = [marek, ania].map(({ id, name }) => ({ id, name }))
  const id = ChatId.make(newChatId())
  const date = {
    askedBy: ania.id,
    askedAt: 2,
    state: "declined",
    endedBy: marek.id,
    startsAt: 3,
    idea: null,
    place: "At my place",
  } as const
  const message = (seq: number, what: "text" | "photo" | "circle", hasFile = what !== "text") => ({
    id: MessageId.make(crypto.randomUUID()),
    seq,
    from: ania.id,
    text: what === "text" ? "Send me money" : "",
    sentAt: seq,
    what,
    hasFile,
    seconds: what === "circle" ? 3 : null,
    words: null,
  })
  const messages = [
    message(1, "text"),
    message(2, "photo"),
    message(3, "circle"),
    message(4, "photo", false),
  ] as const
  const [, sent, filmed] = messages
  // Only chats that began after both agreed to copies get one.
  const [a, b] = people as [(typeof people)[0], (typeof people)[0]]
  yield* all.sql`INSERT INTO chats (id, person_a, name_a, person_b, name_b, created_at, ends_at)
    VALUES (${id}, ${a.id}, ${a.name}, ${b.id}, ${b.name}, ${yield* now}, NULL)`
  const folder = yield* copies.begin({
    id,
    people: [people[0], people[1]] as never,
    endedAt: yield* now,
    dates: [date],
  })
  if (folder === null) return yield* Effect.die("No copy")
  yield* copies.putFile(folder, sent.id, photo)
  yield* copies.putFile(folder, filmed.id, circle)
  yield* copies.putMessages(folder, messages)
  const log = Effect.map(moderation.log(null), (lines) =>
    lines.map(({ did, outcome }) => [did, outcome]),
  )
  const which = { id, about: ania.id }
  const holding = { chat: id, about: ania.id }
  const order = { why: "order", because: "Letter 12" } as const
  const load = (path: string | null | undefined) => {
    const url = new URL(path ?? "", "http://tact")
    const [, , , file = ""] = url.pathname.split("/")
    const kind = url.searchParams.get("kind") as "photo"
    return kept.load({ in: id, id: MessageId.make(file), kind }, url.searchParams)
  }
  const loadOfReport = (path: string | undefined, open: "open" | "openVideo") => {
    const url = new URL(path ?? "", "http://tact")
    return photos[open](PhotoId.make(url.pathname.split("/")[2] ?? ""), url.searchParams)
  }
  const report = all.reports.add(marek.id, { about: ania.id, reason: "money", note: "" })
  /** The call that deletes an account keeps the copy first. */
  const leave = Effect.andThen(all.profileCopies.keep(ania.id), all.accounts.deleteAccount(ania.id))
  return {
    ...all,
    leave,
    ania,
    date,
    holding,
    id,
    load,
    loadOfReport,
    log,
    messages,
    order,
    report,
    which,
  }
})

describe("a report about an ended chat", () => {
  it.effect("has what was said, and the files outlive the copy", () =>
    Effect.gen(function* () {
      const { ania, copyFiles, date, loadOfReport, messages, moderation, report } = yield* start
      yield* report
      copyFiles.files.clear()
      const { reports } = yield* moderation.openCase("Ola", ania.id)
      const copy = reports[0]?.copy
      // Without the photo that Marek never saw.
      assert.deepStrictEqual(
        copy?.messages.map(({ id }) => id),
        messages.slice(0, 3).map(({ id }) => id),
      )
      assert.strictEqual(copy?.messages[0]?.text, "Send me money")
      assert.deepStrictEqual(copy?.dates, [date])
      assert.deepStrictEqual(yield* loadOfReport(copy?.messages[1]?.photo?.path, "open"), photo)
      const video = yield* loadOfReport(copy?.messages[2]?.clip?.path, "openVideo")
      assert.deepInclude(video, { length: circle.length })
    }),
  )

  it.effect("still counts when the copy can't be read", () =>
    Effect.gen(function* () {
      const { ania, copyFiles, moderation, report } = yield* start
      copyFiles.isDown = true
      yield* report
      const { reports } = yield* moderation.openCase("Ola", ania.id)
      assert.deepStrictEqual(reports[0]?.copy?.messages, [])
    }),
  )
})

describe("looking at an ended chat", () => {
  it.effect("needs a reason, and each step is in the log", () =>
    Effect.gen(function* () {
      const { ania, id, kept, load, log, marek, order, which } = yield* start
      const found = yield* kept.find("Ola", { who: phoneOf(2), ...order })
      assert.deepStrictEqual(
        found.map(({ about, chats }) => [about, chats.map((chat) => chat.id)]),
        [[ania.id, [id]]],
      )
      const chat = yield* kept.openChat("Ola", { ...which, ...order })
      assert.deepStrictEqual(
        chat.people.map(({ name }) => name),
        ["Marek", "Ania"],
      )
      assert.deepStrictEqual(
        chat.messages.map(({ path }) => path !== null),
        [false, true, true, false],
      )
      const path = chat.messages[1]?.path
      assert.deepStrictEqual(yield* load(path), photo)
      assert.isNull(yield* load(path?.replace(/key=./, "key=x")))
      yield* TestClock.adjust("1 hour")
      assert.isNull(yield* load(path))
      assert.deepStrictEqual(yield* log, [
        ["openedChat", `order: Letter 12. Chat ${id.slice(-6)}`],
        ["searchedCopies", "order: Letter 12"],
      ])
      // Not with somebody else's id.
      const stranger = { ...which, about: `${marek.id.slice(0, -1)}x` as never, ...order }
      assert.strictEqual(
        (yield* Effect.flip(kept.openChat("Ola", stranger)))._tag,
        "NothingToDecide",
      )
    }),
  )

  it.effect("for a report only when there is one", () =>
    Effect.gen(function* () {
      const { kept, log, report, which } = yield* start
      const reason = { why: "report", because: "She asks for money" } as const
      const search = kept.find("Ola", { who: which.about, ...reason })
      assert.strictEqual((yield* Effect.flip(search))._tag, "NoReport")
      const open = kept.openChat("Ola", { ...which, ...reason })
      assert.strictEqual((yield* Effect.flip(open))._tag, "NoReport")
      assert.deepStrictEqual(yield* log, [])
      yield* report
      yield* open
      assert.lengthOf(yield* search, 1)
    }),
  )

  it.effect("finds someone by the phone number after the account is deleted", () =>
    Effect.gen(function* () {
      const { accounts, ania, kept, order } = yield* start
      yield* accounts.deleteAccount(ania.id)
      const typed = phoneOf(2).replace("+48", "+48 ")
      const found = yield* kept.find("Ola", { who: typed, ...order })
      assert.deepStrictEqual(
        found.map(({ about, chats }) => [about, chats.length]),
        [[ania.id, 1]],
      )
      assert.deepStrictEqual(yield* kept.find("Ola", { who: "nobody@example.com", ...order }), [])
    }),
  )
})

describe("a hold", () => {
  it.effect("keeps the copy until someone ends it", () =>
    Effect.gen(function* () {
      const { copies, count, holding, kept, log } = yield* start
      yield* kept.hold("Ola", { ...holding, because: "Letter 12" })
      assert.deepInclude((yield* kept.held).chats[0]?.held, { by: "Ola", because: "Letter 12" })
      yield* TestClock.adjust("200 days")
      yield* copies.cleanUp
      assert.strictEqual(yield* count("chat_copies"), 1)
      yield* kept.release("Ola", { ...holding, because: "The case is over" })
      assert.deepStrictEqual(yield* kept.held, { chats: [], profiles: [] })
      yield* copies.cleanUp
      assert.strictEqual(yield* count("chat_copies"), 0)
      assert.deepStrictEqual(
        (yield* log).map(([did]) => did),
        ["releasedChat", "heldChat"],
      )
    }),
  )

  it.effect("comes with locked material, and then nothing of the chat opens", () =>
    Effect.gen(function* () {
      const { ania, copies, count, holding, kept, load, moderation, order, report, which } =
        yield* start
      yield* report
      const { messages } = yield* kept.openChat("Ola", { ...which, ...order })
      yield* moderation.lockMaterial("Ola", newDecisionId(), ania.id)
      assert.isNull(yield* load(messages[1]?.path))
      for (const step of [
        kept.openChat("Ola", { ...which, ...order }),
        kept.release("Ola", { ...holding, because: "Not needed" }),
      ]) {
        assert.strictEqual((yield* Effect.flip(step))._tag, "NothingToDecide")
      }
      assert.deepInclude((yield* kept.held).chats[0], { id: which.id, locked: true })
      yield* TestClock.adjust("200 days")
      yield* copies.cleanUp
      assert.strictEqual(yield* count("chat_copies"), 1)
    }),
  )
})

describe("a deleted profile", () => {
  it.effect("opens with a reason, found by a phone number that it never shows", () =>
    Effect.gen(function* () {
      const { ania, kept, leave, log, order, photos } = yield* start
      assert.isNull((yield* kept.find("Ola", { who: ania.id, ...order }))[0]?.profile)
      yield* leave
      yield* photos.deleteFiles(ania.id)
      // The login doesn't rest any more.
      yield* TestClock.adjust("40 days")
      const [found] = yield* kept.find("Ola", { who: phoneOf(2), ...order })
      assert.deepInclude(found?.profile, { about: ania.id, held: null, locked: false })
      const profile = yield* kept.openProfile("Ola", { about: ania.id, ...order })
      assert.strictEqual(profile.name, "Ania")
      assert.notInclude(JSON.stringify(profile), phoneOf(2))
      const [file] = profile.files
      if (file === undefined) return assert.fail("No photo")
      const query = new URL(file.path, "http://tact").searchParams
      const which = { in: ania.id, id: file.id, kind: "photo" } as const
      assert.isNotNull(yield* kept.load(which, query))
      assert.isNull(yield* kept.load({ ...which, kind: "video" }, query))
      assert.deepStrictEqual((yield* log)[0], ["openedProfile", "order: Letter 12"])
    }),
  )

  it.effect("is held by a moderator, or with locked material, and then doesn't open", () =>
    Effect.gen(function* () {
      const { ania, count, kept, leave, moderation, order, profileCopies, report } = yield* start
      yield* report
      yield* leave
      const profile = { chat: null, about: ania.id }
      yield* kept.hold("Ola", { ...profile, because: "Letter 12" })
      assert.lengthOf((yield* kept.held).profiles, 1)
      yield* kept.release("Ola", { ...profile, because: "The case is over" })
      assert.lengthOf((yield* kept.held).profiles, 0)

      yield* moderation.lockMaterial("Ola", newDecisionId(), ania.id)
      assert.deepInclude((yield* kept.held).profiles[0], { about: ania.id, locked: true })
      const open = kept.openProfile("Ola", { about: ania.id, ...order })
      assert.strictEqual((yield* Effect.flip(open))._tag, "NothingToDecide")
      yield* TestClock.adjust("200 days")
      yield* profileCopies.cleanUp
      assert.strictEqual(yield* count("profile_copies"), 1)
    }),
  )
})
