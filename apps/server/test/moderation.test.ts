import { assert, describe, it } from "@effect/vitest"
import { ChatId, MessageId, PhotoId, type UserId } from "@tact/api"
import { Context, Effect, Exit, Layer, Ref } from "effect"
import { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import { personOf } from "../src/accounts/Accounts.ts"
import { ChatDirectory } from "../src/chat/ChatDirectory.ts"
import { newDecisionId } from "../src/region.ts"
import { phoneOf, reasonOf } from "./startAccounts.ts"
import { startFeed } from "./startFeed.ts"
import { testJpeg } from "./testJpeg.ts"
import { longVideo } from "./testVideo.ts"

/** Marek reported Ania. She has the second phone number. */
const start = Effect.gen(function* () {
  const all = yield* startFeed
  const directory = Context.get(
    yield* Layer.build(
      ChatDirectory.layer.pipe(Layer.provide(Layer.succeed(SqlClient.SqlClient, all.sql))),
    ),
    ChatDirectory,
  )
  const { marek, moderation, photos, reports, seenIn } = all
  const ania = yield* all.join("woman", ["man"])
  yield* seenIn(marek.id)
  yield* reports.add(marek.id, { about: ania.id, reason: "threats", note: "Help" })
  const openCase = Effect.orDie(moderation.openCase("Ola", ania.id))
  const decide = Effect.fnUntraced(function* (
    measure: "warning" | "faceCheck" | "closed" | null,
    id = newDecisionId(),
  ) {
    const ids = (yield* openCase).reports.map((report) => report.id)
    const decision = { id, about: ania.id, rule: "threats", note: "Three messages" } as const
    yield* moderation.decideCase("Ola", { ...decision, reports: ids, measure })
    return id
  })
  const me = all.accounts.look(ania.id)
  const load = (path: string, open: "open" | "openVideo" = "open") => {
    const url = new URL(path, "http://tact")
    return photos[open](PhotoId.make(url.pathname.split("/")[2] ?? ""), url.searchParams)
  }
  const did = Effect.map(moderation.log(null), (log) => log.map((each) => each.did))
  return { ...all, ania, decide, did, directory, load, me, openCase }
})

describe("the queue and a case", () => {
  it.effect("puts minors first, and opens only somebody who was reported", () =>
    Effect.gen(function* () {
      const { ania, join, load, marek, moderation, openCase, reports, seenIn, did } = yield* start
      const young = yield* join("woman", ["man"])
      yield* TestClock.adjust("1 minute")
      yield* seenIn(marek.id)
      yield* reports.add(marek.id, { about: young.id, reason: "under18", note: "" })
      const { cases } = yield* moderation.queue
      assert.deepStrictEqual(
        cases.map((each) => [each.about, each.reasons, each.reports]),
        [
          [young.id, ["under18"], 1],
          [ania.id, ["threats"], 1],
        ],
      )
      const refused = yield* Effect.flip(moderation.openCase("Ola", marek.id))
      assert.strictEqual(refused._tag, "NothingToDecide")

      const { now, reports: found } = yield* openCase
      assert.deepInclude(now, { closed: false, faceCheck: "passed" })
      assert.notInclude(JSON.stringify(now), "wantsToMeet")
      const copy = found[0]?.copy
      assert.strictEqual(copy?.profile.name, "Ania")
      assert.isNotNull(yield* load(copy?.files[0]?.path ?? ""))
      assert.isNotNull(yield* load(now?.files[0]?.path ?? ""))
      assert.deepStrictEqual(yield* did, ["openedCase"])
    }).pipe(Effect.scoped),
  )

  it.effect("shows the pictures of a chat after the chat and the account are gone", () =>
    Effect.gen(function* () {
      const { accounts, join, load, marek, moderation, photos, reports, said, seenIn } =
        yield* start
      const ola = yield* join("woman", ["man"])
      yield* TestClock.adjust("1 minute")
      yield* seenIn(marek.id)
      const photo = {
        state: "shown",
        width: 1,
        height: 1,
        blur: null,
        path: "/chats/x/photos/y?key=z",
      } as const
      const id = MessageId.make(crypto.randomUUID())
      const clip = {
        kind: "circle",
        state: "shown",
        seconds: 3,
        bars: "",
        words: null,
        blur: null,
        path: "/chats/x/clips/y?key=z",
        length: 1_500_000,
      } as const
      const filmed = MessageId.make(crypto.randomUUID())
      const each = { from: ola.id, text: "", sentAt: 1 }
      const date = {
        askedBy: ola.id,
        askedAt: 2,
        state: "declined",
        endedBy: marek.id,
        startsAt: 3,
        times: [3],
        idea: null,
        place: "At my place",
      } as const
      yield* Ref.set(said, {
        messages: [
          { ...each, id, seq: 1, photo, clip: null },
          { ...each, id: filmed, seq: 2, photo: null, clip },
        ],
        dates: [date],
      })
      yield* reports.add(marek.id, { about: ola.id, reason: "sexual", note: "" })
      yield* accounts.deleteAccount(ola.id)
      yield* photos.deleteFiles(ola.id)
      const { now, reports: found } = yield* moderation.openCase("Ola", ola.id)
      assert.isNull(now)
      const copy = found[0]?.copy
      assert.deepStrictEqual(yield* load(copy?.messages[0]?.photo?.path ?? ""), new Uint8Array([1]))
      assert.deepStrictEqual(copy?.dates, [date])
      const circle = yield* load(copy?.messages[1]?.clip?.path ?? "", "openVideo")
      assert.strictEqual(circle?.length, 1_500_000)
      assert.isNotNull(yield* load(copy?.files[0]?.path ?? ""))
    }).pipe(Effect.scoped),
  )
})

describe("the page that was open", () => {
  it.effect("comes with the report, and goes with the other copies", () =>
    Effect.gen(function* () {
      const { join, marek, moderation, photos, profiles, reports, seenIn, sql } = yield* start
      const ola = yield* join("woman", ["man"])
      const id = PhotoId.make(crypto.randomUUID())
      yield* photos.addVideo(ola.id, id, "aboutMe", longVideo())
      yield* photos.caption(ola.id, id, [
        { text: "I like rain", from: 0, to: 1 },
        { text: "and records", from: 1, to: 2 },
      ])
      yield* profiles.save(ola.id, { height: 170, tastes: ["music"], languages: ["pl"] })
      yield* TestClock.adjust("1 minute")
      yield* seenIn(marek.id)
      const page = { page: "video", video: id, second: 1.4 } as const
      yield* reports.add(marek.id, { about: ola.id, reason: "fake", note: "", page })
      // Changed right after it was reported.
      yield* photos.remove(ola.id, id)
      yield* profiles.save(ola.id, { height: null, tastes: [], languages: [] })
      const { reports: found } = yield* moderation.openCase("Ola", ola.id)
      const copy = found[0]?.copy
      assert.deepStrictEqual(copy?.page, { open: page, caption: "and records" })
      assert.deepInclude(copy?.profile.details, { height: 170, tastes: ["music"] })
      assert.isTrue(copy?.files.some((file) => file.id === id))

      yield* moderation.decideCase("Ola", {
        id: newDecisionId(),
        about: ola.id,
        rule: "fake",
        note: "",
        reports: found.map((report) => report.id),
        measure: null,
      })
      yield* TestClock.adjust("91 days")
      yield* moderation.cleanUp
      const kept = yield* sql`SELECT id FROM reports WHERE page IS NOT NULL`
      assert.lengthOf(kept, 0)
    }).pipe(Effect.scoped),
  )
})

describe("a video in a report", () => {
  it.effect("is a copy that stays after the account", () =>
    Effect.gen(function* () {
      const { accounts, join, load, marek, moderation, photos, reports, seenIn } = yield* start
      const ola = yield* join("woman", ["man"])
      const id = PhotoId.make(crypto.randomUUID())
      yield* photos.addVideo(ola.id, id, "aboutMe", longVideo())
      yield* photos.caption(ola.id, id, [
        { text: "I like rain", from: 0, to: 1 },
        { text: "and records", from: 1, to: 2 },
      ])
      yield* TestClock.adjust("1 minute")
      yield* seenIn(marek.id)
      yield* reports.add(marek.id, { about: ola.id, reason: "fake", note: "" })
      yield* accounts.deleteAccount(ola.id)
      yield* photos.deleteFiles(ola.id)
      const { reports: found } = yield* moderation.openCase("Ola", ola.id)
      const copy = found[0]?.copy?.files.find((file) => file.isVideo)
      assert.deepStrictEqual(copy?.captions, ["I like rain", "and records"])
      const video = yield* load(copy?.path ?? "", "openVideo")
      assert.isAbove(video && "length" in video ? video.length : 0, 1_000_000)
    }).pipe(Effect.scoped),
  )
})

describe("a decision", () => {
  it.effect("can be that nothing was wrong, and only the reporter hears of it", () =>
    Effect.gen(function* () {
      const { ania, decide, decisions, marek, me, moderation, openCase } = yield* start
      yield* decide(null)
      assert.deepStrictEqual(yield* decisions.newsFor(ania.id), {
        decisions: [],
        answers: [],
        missed: [],
      })
      assert.isNull((yield* me).decision)
      const { answers } = yield* decisions.newsFor(marek.id)
      assert.deepInclude(answers[0], { acted: false, name: null })
      const ids = answers.map((answer) => answer.id)
      yield* decisions.markRead(ania.id, [], ids)
      assert.lengthOf((yield* decisions.newsFor(marek.id)).answers, 1)
      yield* decisions.markRead(marek.id, [], ids)
      assert.lengthOf((yield* decisions.newsFor(marek.id)).answers, 0)
      assert.lengthOf((yield* moderation.queue).cases, 0)
      assert.isNotNull((yield* openCase).reports[0]?.closedAt)
    }).pipe(Effect.scoped),
  )

  it.effect("is made once, and never says who reported", () =>
    Effect.gen(function* () {
      const { ania, count, decide, decisions, marek } = yield* start
      const id = yield* decide("warning")
      yield* decide("warning", id)
      const late = yield* Effect.flip(decide("closed"))
      assert.strictEqual(late._tag, "NothingToDecide")
      assert.strictEqual(yield* count("decisions"), 1)
      const news = yield* decisions.newsFor(ania.id)
      assert.deepInclude(news.decisions[0], { id, measure: "warning", appeal: "possible" })
      assert.notInclude(JSON.stringify(news), marek.id)
      assert.notInclude(JSON.stringify(news), "Ola")
    }).pipe(Effect.scoped),
  )

  it.effect("asks for a new face check, which stops the chats until it is passed", () =>
    Effect.gen(function* () {
      const { accounts, ania, decide, directory, join, me, toldAbout } = yield* start
      const other = yield* join("man", ["woman"])
      const id = yield* decide("faceCheck")
      const asked = yield* me
      assert.strictEqual(asked.faceCheck.state, "neededAgain")
      assert.deepInclude(asked.decision, { id, measure: "faceCheck" })
      assert.deepStrictEqual(toldAbout.at(-1), [ania.id])
      assert.strictEqual(yield* directory.standingOf([ania, other]), "stopped")
      yield* accounts.passFaceCheck(asked, { _tag: "OnPhone" })
      assert.isNull((yield* me).decision)
      assert.strictEqual(yield* directory.standingOf([ania, other]), "open")
    }).pipe(Effect.scoped),
  )
})

describe("a closed account", () => {
  it.effect("is hidden, can only sign in to see why, and its logins open no other", () =>
    Effect.gen(function* () {
      const all = yield* start
      const { accounts, ania, decide, directory, join, logins, me, phoneProof, seenIn } = all
      const other = yield* join("man", ["woman"])
      assert.include(yield* seenIn(other.id), ania.id)
      const id = yield* decide("closed")
      // With a diamond, because the feed of the phone may still show her.
      yield* all.purse.buy(other.id, { _tag: "StandIn", id: "one", pack: "diamonds7" })
      const note = { id: MessageId.make(crypto.randomUUID()), text: "Hi" }
      const refused = yield* Effect.flip(all.likes.sendNote(other, ania.id, note))
      assert.strictEqual(refused.reason, "notPossible")
      assert.strictEqual((yield* all.purse.look(other.id)).balance, 7)
      assert.notInclude(yield* seenIn(other.id), ania.id)
      assert.strictEqual(yield* directory.standingOf([ania, other]), "gone")
      const phone = phoneOf(2)
      yield* TestClock.adjust("2 minutes")
      const { me: again, token } = yield* all.signInWith(yield* phoneProof(phone))
      assert.strictEqual(again.id, ania.id)
      assert.deepInclude(again.decision, { id, measure: "closed", rule: "threats" })
      const stopped = yield* Effect.flip(
        Effect.flatMap(Effect.orDie(accounts.verify(token)), personOf),
      )
      assert.strictEqual(stopped._tag, "AccountClosed")

      yield* accounts.deleteAccount((yield* me).id)
      yield* TestClock.adjust("40 days")
      const banned = Effect.flatMap(phoneProof(phone), (proof) =>
        Effect.flatMap(logins.prove(proof), logins.checkFree),
      )
      assert.strictEqual(yield* reasonOf(banned), "banned")
      yield* TestClock.adjust(`${3 * 366} days`)
      yield* accounts.cleanUp
      yield* banned
    }).pipe(Effect.scoped),
  )

  it.effect("comes back when an appeal is right", () =>
    Effect.gen(function* () {
      const { ania, count, decide, decisions, me, moderation, join, seenIn } = yield* start
      const other = yield* join("man", ["woman"])
      const id = yield* decide("closed")
      yield* decisions.appeal(other.id, id, "joke", "")
      assert.lengthOf((yield* moderation.queue).appeals, 0)
      yield* decisions.appeal(ania.id, id, "revenge", " He is angry ")
      yield* decisions.appeal(ania.id, id, "joke", "Again")
      assert.strictEqual((yield* me).decision?.appeal, "waiting")
      const { appeals } = yield* moderation.queue
      assert.deepInclude(appeals[0], { decision: id, decidedBy: "Ola", measure: "closed" })
      const { decisions: past } = yield* moderation.openCase("Ewa", ania.id)
      assert.deepInclude(past[0]?.appeal, { reason: "revenge", note: "He is angry" })

      yield* decisions.markRead(ania.id, [id], [])
      yield* moderation.decideAppeal("Ewa", id, true)
      assert.isNull((yield* me).decision)
      assert.include(yield* seenIn(other.id), ania.id)
      assert.strictEqual(yield* count("banned_logins"), 0)
      const news = yield* decisions.newsFor(ania.id)
      assert.deepInclude(news.decisions[0], { id, appeal: "reversed" })
      const twice = yield* Effect.flip(moderation.decideAppeal("Ewa", id, false))
      assert.strictEqual(twice._tag, "NothingToDecide")
    }).pipe(Effect.scoped),
  )

  it.effect("is no less closed when the person had deleted it before we decided", () =>
    Effect.gen(function* () {
      const { accounts, ania, count, decide, logins, phoneProof } = yield* start
      yield* accounts.deleteAccount(ania.id)
      const rests = yield* count("released_logins")
      yield* TestClock.adjust("20 days")
      yield* decide("closed")
      // Nothing but the scrambled logins that were already kept.
      assert.strictEqual(yield* count("banned_logins"), rests)
      yield* TestClock.adjust("20 days")
      yield* accounts.cleanUp
      assert.strictEqual(yield* count("released_logins"), 0)
      const comesBack = Effect.flatMap(phoneProof(phoneOf(2)), (proof) =>
        Effect.flatMap(logins.prove(proof), logins.checkFree),
      )
      assert.strictEqual(yield* reasonOf(comesBack), "banned")
      yield* TestClock.adjust(`${3 * 366} days`)
      yield* accounts.cleanUp
      yield* comesBack
    }).pipe(Effect.scoped),
  )

  it.effect("lets the logins go when an appeal is right, also after the account was deleted", () =>
    Effect.gen(function* () {
      const { accounts, ania, count, decide, decisions, moderation } = yield* start
      const id = yield* decide("closed")
      yield* decisions.appeal(ania.id, id, "joke", "")
      yield* accounts.deleteAccount(ania.id)
      assert.isAbove(yield* count("banned_logins"), 0)
      yield* moderation.decideAppeal("Ewa", id, true)
      assert.strictEqual(yield* count("banned_logins"), 0)
    }).pipe(Effect.scoped),
  )

  it.effect("is deleted 30 days after a rejected appeal, or when it is too late for one", () =>
    Effect.gen(function* () {
      for (const appeals of [true, false]) {
        const { ania, count, decide, decisions, me, moderation } = yield* start
        const id = yield* decide("closed")
        if (appeals) {
          yield* decisions.appeal(ania.id, id, "notMe", "")
          yield* moderation.decideAppeal("Ewa", id, false)
          assert.strictEqual((yield* me).decision?.appeal, "rejected")
        }
        const before = yield* count("user")
        yield* TestClock.adjust(appeals ? "29 days" : "182 days")
        yield* moderation.cleanUp
        assert.strictEqual(yield* count("user"), before)
        yield* TestClock.adjust("2 days")
        yield* moderation.cleanUp
        assert.strictEqual(yield* count("user"), before - 1)
        assert.isAbove(yield* count("banned_logins"), 0)
      }
    }).pipe(Effect.scoped),
  )
})

describe("copies of reported content", () => {
  it.effect("are deleted 90 days after the case, but not while an appeal waits", () =>
    Effect.gen(function* () {
      const { ania, decide, decisions, load, moderation, openCase, pictures } = yield* start
      const id = yield* decide("warning")
      const path = (yield* openCase).reports[0]?.copy?.files[0]?.path ?? ""
      yield* TestClock.adjust("89 days")
      yield* decisions.appeal(ania.id, id, "joke", "")
      yield* TestClock.adjust("20 days")
      yield* moderation.cleanUp
      assert.isNotNull((yield* openCase).reports[0]?.copy)
      yield* moderation.decideAppeal("Ewa", id, false)
      yield* TestClock.adjust("91 days")
      const before = pictures.size
      yield* moderation.cleanUp
      assert.isBelow(pictures.size, before)
      assert.isNull((yield* openCase).reports[0]?.copy)
      assert.isNull(yield* load(path))
      yield* TestClock.adjust(`${3 * 366} days`)
      yield* moderation.cleanUp
      const nothing = yield* Effect.flip(moderation.openCase("Ola", ania.id))
      assert.strictEqual(nothing._tag, "NothingToDecide")
      assert.lengthOf(yield* moderation.log(null), 0)
    }).pipe(Effect.scoped),
  )

  it.effect("are locked at the second try, and nothing of the first one stays", () =>
    Effect.gen(function* () {
      const { ania, moderation, pictures, picturesDown, sql } = yield* start
      const before = new Set(pictures.keys())
      yield* Ref.set(picturesDown, true)
      yield* Effect.exit(moderation.lockMaterial("Ola", newDecisionId(), ania.id))
      yield* Ref.set(picturesDown, false)
      yield* moderation.lockMaterial("Ola", newDecisionId(), ania.id)
      const kept = sql`SELECT id FROM reports WHERE from_id = 'moderator'`
      assert.lengthOf(yield* kept, 2)
      const copies = [...pictures.keys()].filter((key) => !before.has(key))
      yield* moderation.cleanUp
      assert.lengthOf(yield* kept, 1)
      assert.includeMembers([...pictures.keys()], copies)
    }).pipe(Effect.scoped),
  )

  it.effect("are locked away for the authorities, and nothing deletes them", () =>
    Effect.gen(function* () {
      const { ania, count, load, me, moderation, openCase, sql, did } = yield* start
      const before = yield* openCase
      yield* moderation.lockMaterial("Ola", newDecisionId(), ania.id)
      assert.strictEqual((yield* me).decision?.measure, "closed")
      const after = yield* openCase
      assert.deepInclude(after, { locked: true, now: null, reports: [] })
      for (const file of [
        ...(before.now?.files ?? []),
        ...(before.reports[0]?.copy?.files ?? []),
      ]) {
        assert.isNull(yield* load(file.path))
      }
      assert.include(yield* did, "lockedMaterial")
      yield* TestClock.adjust(`${4 * 366} days`)
      yield* moderation.cleanUp
      const kept = yield* sql`SELECT * FROM reports WHERE locked_at IS NOT NULL AND files <> '[]'`
      assert.lengthOf(kept, 2)
      assert.strictEqual(yield* count("reports"), 2)
    }).pipe(Effect.scoped),
  )
})

describe("a photo that waits", () => {
  /** The check refused a photo of Marek, and Ola agreed. */
  const takeDown = Effect.gen(function* () {
    const all = yield* start
    const { marek, moderation, photos, verdict } = all
    const id = PhotoId.make(crypto.randomUUID())
    const jpeg = testJpeg(1300)
    yield* Ref.set(verdict, "refused")
    yield* photos.add(marek.id, id, jpeg)
    yield* photos.askPerson(marek.id, id)
    const decision = { id, decision: newDecisionId(), rule: "sexual", note: "" } as const
    const own = (which: PhotoId = id) =>
      Effect.map(photos.listFor(marek.id, "owner"), (mine) => {
        const { state, afterNo } = mine.find((each) => each.id === which) ?? {}
        return [state, afterNo]
      })
    assert.deepInclude((yield* moderation.queue).photos[0], { id, appeal: null })
    yield* moderation.decidePhoto("Ola", { ...decision, state: "refused" })
    return { ...all, decision, id, jpeg, own }
  })

  it.effect("is decided by a person, and after one appeal the answer is final", () =>
    Effect.gen(function* () {
      const { decision, decisions, id, load, marek, moderation, own, photos, profilesChanged } =
        yield* takeDown
      const news = Effect.map(decisions.newsFor(marek.id), (all) =>
        all.decisions.map(({ measure, rule, appeal }) => [measure, rule, appeal]),
      )
      assert.deepStrictEqual(yield* news, [["photo", "sexual", "possible"]])
      assert.deepStrictEqual(yield* own(), ["refused", "appeal"])

      // The first question was answered.
      yield* photos.askPerson(marek.id, id)
      assert.lengthOf((yield* moderation.queue).photos, 0)

      yield* photos.appeal(marek.id, id, " It is a statue ")
      yield* photos.appeal(marek.id, id, "Again")
      assert.deepStrictEqual(yield* own(), ["asked", undefined])
      const queue = yield* moderation.queue
      const appeal = { refusedBy: "Ola", note: "It is a statue" }
      assert.deepStrictEqual(
        queue.photos.map((each) => each.appeal),
        [appeal],
      )
      assert.lengthOf(queue.appeals, 0)
      const { about, file } = yield* moderation.openPhoto("Ewa", id)
      assert.strictEqual(about, marek.id)
      assert.isNotNull(yield* load(file.path))

      const last = { ...decision, decision: newDecisionId(), rule: "other", state: "refused" }
      yield* moderation.decidePhoto("Ewa", { ...last, rule: "other", state: "refused" })
      assert.deepStrictEqual(yield* news, [["photo", "other", "rejected"]])
      assert.deepStrictEqual(yield* own(), ["refused", "nothing"])
      yield* photos.askPerson(marek.id, id)
      yield* photos.appeal(marek.id, id, "Please")
      assert.deepStrictEqual(yield* own(), ["refused", "nothing"])
      assert.lengthOf((yield* moderation.queue).photos, 0)
      assert.deepStrictEqual(profilesChanged, [marek.id, marek.id])
    }).pipe(Effect.scoped),
  )

  it.effect("is back after an appeal that was right, and not remembered", () =>
    Effect.gen(function* () {
      const { count, decision, decisions, id, jpeg, marek, moderation, own, photos, verdict } =
        yield* takeDown
      // The same one again, while the first answer still counts.
      const copy = PhotoId.make(crypto.randomUUID())
      yield* photos.add(marek.id, copy, jpeg)
      yield* photos.appeal(marek.id, id, "It is a statue")
      yield* moderation.decidePhoto("Ewa", { ...decision, state: "blurred" })
      assert.deepStrictEqual(yield* own(), ["blurred", undefined])
      assert.deepStrictEqual(yield* own(copy), ["blurred", undefined])
      const news = (yield* decisions.newsFor(marek.id)).decisions
      assert.deepStrictEqual(
        news.map(({ appeal }) => appeal),
        ["reversed"],
      )
      assert.strictEqual(yield* count("fingerprints"), 0)
      yield* photos.remove(marek.id, id)
      yield* Ref.set(verdict, "shown")
      const again = yield* photos.add(marek.id, PhotoId.make(crypto.randomUUID()), jpeg)
      assert.strictEqual(again.state, "shown")
    }).pipe(Effect.scoped),
  )

  it.effect("is recognized when it is uploaded again, also by somebody else", () =>
    Effect.gen(function* () {
      const { ania, cleanUp, count, id, jpeg, marek, own, photos, verdict } = yield* takeDown
      yield* photos.remove(marek.id, id)
      yield* Ref.set(verdict, "shown")
      const again = PhotoId.make(crypto.randomUUID())
      // The answer from before still counts, and so does the one appeal.
      assert.strictEqual((yield* photos.add(marek.id, again, jpeg)).afterNo, "appeal")
      assert.deepStrictEqual(yield* own(again), ["refused", "appeal"])
      yield* photos.askPerson(marek.id, again)
      assert.deepStrictEqual(yield* own(again), ["refused", "appeal"])

      // For somebody else no person has looked yet, so they can ask.
      const theirs = PhotoId.make(crypto.randomUUID())
      const added = yield* photos.add(ania.id, theirs, jpeg)
      assert.strictEqual(added.state, "refused")
      assert.isUndefined(added.afterNo)
      yield* photos.askPerson(ania.id, theirs)
      const states = (yield* photos.listFor(ania.id, "owner")).map(({ state }) => state)
      assert.include(states, "asked")

      const other = yield* photos.add(ania.id, PhotoId.make(crypto.randomUUID()), testJpeg(1400))
      assert.strictEqual(other.state, "shown")

      yield* TestClock.adjust("366 days")
      yield* cleanUp.run
      assert.strictEqual(yield* count("fingerprints"), 0)
    }).pipe(Effect.scoped),
  )

  it.effect("is forgotten when a moderator says so", () =>
    Effect.gen(function* () {
      const { count, decision, did, id, jpeg, marek, moderation, photos, verdict } = yield* takeDown
      const remembered = Effect.map(moderation.openCase("Ewa", marek.id), ({ decisions }) =>
        decisions.map(({ isRemembered }) => isRemembered),
      )
      assert.deepStrictEqual(yield* remembered, [true])
      yield* moderation.forgetPhoto("Ewa", decision.decision)
      assert.strictEqual((yield* did)[0], "forgotPhoto")
      assert.strictEqual(yield* count("fingerprints"), 0)
      assert.deepStrictEqual(yield* remembered, [false])
      const twice = moderation.forgetPhoto("Ewa", decision.decision)
      assert.strictEqual((yield* Effect.flip(twice))._tag, "NothingToDecide")

      yield* photos.remove(marek.id, id)
      yield* Ref.set(verdict, "shown")
      const again = yield* photos.add(marek.id, PhotoId.make(crypto.randomUUID()), jpeg)
      assert.strictEqual(again.state, "shown")
    }).pipe(Effect.scoped),
  )

  it.effect("of someone without a case is nobody's business once it is decided", () =>
    Effect.gen(function* () {
      const { marek, moderation, photos } = yield* start
      const [photo] = yield* photos.listFor(marek.id as UserId, "owner")
      const refused = yield* Effect.flip(moderation.openPhoto("Ola", photo?.id as PhotoId))
      assert.strictEqual(refused._tag, "NothingToDecide")
    }).pipe(Effect.scoped),
  )

  it.effect("can be looked at again when only the AI has decided about it", () =>
    Effect.gen(function* () {
      const { decisions, marek, moderation, photos, profilesChanged, sql } = yield* start
      const [photo] = yield* photos.listFor(marek.id, "owner")
      const id = photo?.id as PhotoId
      yield* sql`INSERT INTO ai_opinions (photo_id, is_video, said, verdict, asked_at)
        VALUES (${id}, 0, 'ADULT FINE', 'shown', 0)`
      const decision = { id, decision: newDecisionId(), rule: "sexual", note: "" } as const
      yield* moderation.decidePhoto("Ola", { ...decision, state: "shown" })
      assert.lengthOf((yield* decisions.newsFor(marek.id)).decisions, 0)
      assert.deepStrictEqual(profilesChanged, [])
      yield* moderation.decidePhoto("Ola", { ...decision, state: "refused" })
      assert.deepStrictEqual(profilesChanged, [marek.id])
      assert.strictEqual((yield* photos.listFor(marek.id, "owner"))[0]?.state, "refused")
      assert.lengthOf((yield* decisions.newsFor(marek.id)).decisions, 1)
    }).pipe(Effect.scoped),
  )
})

describe("a photo from a chat that waits", () => {
  const CHAT = ChatId.make("eu_chat_0b0e7a52-6c1b-4a53-9d5c-0d2f5f0d1a01")

  /** Ania sent it to Marek. */
  const sendPhoto = Effect.gen(function* () {
    const all = yield* start
    const { ania, directory, marek, now } = all
    const people = [ania, marek] as const
    const endsAt = (yield* now) + 3_600_000
    yield* directory.add({ id: CHAT, people }, yield* now, endsAt)
    const id = MessageId.make(crypto.randomUUID())
    const path = `/chats/${CHAT}/photos/${id}?key=for-moderators`
    const photo = { state: "checking", width: 900, height: 1200, blur: null, path } as const
    const sentAt = yield* now
    const message = { id, seq: 1, from: ania.id, text: "", photo, clip: null, sentAt }
    yield* directory.askModerator(CHAT, message)
    const decision = {
      id: PhotoId.make(id),
      decision: newDecisionId(),
      rule: "sexual",
      note: "No",
    } as const
    return { ...all, decision, endsAt, id, path }
  })

  it.effect("is in the same list, and its sender hears why it was refused", () =>
    Effect.gen(function* () {
      const { ania, chatsDown, decidedInChat, decision, decisions, did, endsAt, id, path, ...all } =
        yield* sendPhoto
      const { count, moderation } = all
      const queued = (yield* moderation.queue).photos
      assert.lengthOf(queued, 1)
      assert.deepInclude(queued[0], { id: decision.id, isVideo: false, chat: { endsAt } })
      const opened = yield* moderation.openPhoto("Ola", decision.id)
      assert.deepInclude(opened, { about: ania.id, isInChat: true })
      assert.strictEqual(opened.file.path, path)

      const refuse = moderation.decidePhoto("Ola", { ...decision, state: "refused" })
      yield* Ref.set(chatsDown, true)
      assert.isTrue(Exit.isFailure(yield* Effect.exit(refuse)))
      assert.lengthOf((yield* moderation.queue).photos, 1)
      yield* Ref.set(chatsDown, false)
      assert.strictEqual(yield* count("fingerprints"), 0)
      yield* refuse
      assert.strictEqual(yield* count("fingerprints"), 1)
      assert.deepStrictEqual(decidedInChat, [[CHAT, id, "refused"]])
      assert.lengthOf((yield* moderation.queue).photos, 0)
      const news = yield* decisions.newsFor(ania.id)
      assert.deepInclude(news.decisions[0], { measure: "chatPhoto", rule: "sexual", note: "No" })
      assert.deepStrictEqual(yield* did, ["decidedPhoto", "openedPhoto"])
    }).pipe(Effect.scoped),
  )

  it.effect("goes with its chat", () =>
    Effect.gen(function* () {
      const { decision, directory, moderation } = yield* sendPhoto
      yield* TestClock.adjust("2 hours")
      assert.lengthOf((yield* moderation.queue).photos, 0)
      yield* directory.remove(CHAT)
      const gone = yield* Effect.flip(moderation.openPhoto("Ola", decision.id))
      assert.strictEqual(gone._tag, "NothingToDecide")
    }).pipe(Effect.scoped),
  )

  it.effect("is copied for the authorities before the chat ends", () =>
    Effect.gen(function* () {
      const { ania, count, id, moderation, pictures, picturesDown, me } = yield* sendPhoto
      const lock = moderation.lockMaterial("Ola", newDecisionId(), ania.id)
      yield* Ref.set(picturesDown, true)
      assert.isTrue(Exit.isFailure(yield* Effect.exit(lock)))
      assert.isNull((yield* me).decision)
      yield* Ref.set(picturesDown, false)
      yield* lock
      assert.strictEqual((yield* me).decision?.measure, "closed")
      assert.isTrue([...pictures.keys()].some((key) => key.includes(id)))
      assert.strictEqual(yield* count("chat_files"), 0)
    }).pipe(Effect.scoped),
  )
})
