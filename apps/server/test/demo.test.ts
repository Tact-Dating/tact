import { assert, describe, it } from "@effect/vitest"
import {
  CLIP_SECONDS,
  LoudnessBars,
  MATCHING_CONSENT,
  MessageId,
  nameProblem,
  PhoneNumber,
  PhotoId,
  ProfileDetails,
  type UserId,
} from "@tact/api"
import { Clock, ConfigProvider, Effect, Redacted, Ref, Schema } from "effect"
import { TestClock } from "effect/testing"
import { REVIEWER_LIMITS } from "../src/accounts/PhoneCodes.ts"
import { demoPhotos, demoVoices } from "../src/demo/demoChatFiles.ts"
import { DEMO_CHATS, DEMO_PEOPLE, JOINED, LIKING, REVIEWER } from "../src/demo/demoPeople.ts"
import { cleanJpeg } from "../src/profiles/jpeg.ts"
import { cleanMp4 } from "../src/profiles/mp4.ts"
import { releaseConfig } from "../src/releaseConfig.ts"
import { phoneOf, reasonOf, startAccounts } from "./startAccounts.ts"
import { testJpeg } from "./testJpeg.ts"

const phone = PhoneNumber.make("+48107654321")
const code = "482913"

const start = Effect.gen(function* () {
  const all = yield* startAccounts({
    clientIds: { google: [], apple: [] },
    reviewer: { phone, code: Redacted.make(code) },
  })
  const { accounts, codes, demo, feeds, signInWith } = all
  /** What the server does when a reviewer signs in. */
  const review = Effect.gen(function* () {
    yield* codes.send(phone, "en", undefined)
    const { me } = yield* signInWith({ _tag: "Phone", phone, code })
    yield* demo.prepare(me.id)
    return { id: me.id, name: REVIEWER.name }
  })
  const seenIn = (id: UserId) =>
    Effect.map(feeds.open(id), ({ people }) => people.map((person) => person.id))
  /** Would like to meet anyone, and has just been here. */
  const realPerson = Effect.gen(function* () {
    const { me } = yield* signInWith(yield* all.phoneProof(phoneOf(1)))
    yield* accounts.setBirthDate(me, "1994-05-14")
    yield* accounts.setName(me, "Ania")
    const wantsToMeet = ["woman", "man", "non-binary"] as const
    const consent = { version: MATCHING_CONSENT.version, language: "en" } as const
    yield* accounts.setMatching(me, { sex: "woman", wantsToMeet, consent })
    yield* accounts.passFaceCheck(me, { _tag: "OnPhone" })
    yield* all.photos.add(me.id, PhotoId.make(crypto.randomUUID()), testJpeg())
    yield* all.profiles.save(me.id, { hereFor: "date" })
    yield* all.profiles.finish(me.id)
    yield* feeds.wasHere(me.id)
    return me.id
  })
  return { ...all, realPerson, review, seenIn }
})

describe("the reviewers' way in", () => {
  it.effect("is one number with one code, and no text is sent", () =>
    Effect.gen(function* () {
      const { accounts, codes, demo, review, texts } = yield* start
      const { id } = yield* review
      assert.strictEqual((yield* review).id, id)
      assert.lengthOf(yield* Ref.get(texts), 0)
      const proof = (typed: string) => ({ _tag: "Phone", phone, code: typed }) as const
      assert.isTrue(demo.isReviewer(proof(code)))
      assert.isFalse(demo.isReviewer({ ...proof(code), phone: phoneOf(1) }))

      // Used up by signing in, so it has to be asked for again, like any other code.
      assert.strictEqual(yield* reasonOf(accounts.signIn(proof(code))), "codeExpired")
      yield* codes.send(phone, "en", undefined)
      for (let n = 0; n < 5; n++) {
        assert.strictEqual(yield* reasonOf(accounts.signIn(proof("000000"))), "wrongCode")
      }
      assert.strictEqual(yield* reasonOf(accounts.signIn(proof(code))), "codeExpired")

      // Three so far. Guessing ends here.
      for (let n = 3; n < REVIEWER_LIMITS[0].codes; n++) yield* codes.send(phone, "en", undefined)
      assert.strictEqual(yield* reasonOf(codes.send(phone, "en", undefined)), "tooManyCodes")
      yield* TestClock.adjust("1 day")
      yield* review
    }),
  )

  it.effect("the setting takes only numbers that no phone has", () =>
    Effect.gen(function* () {
      const read = (value?: string) =>
        releaseConfig.parse(
          ConfigProvider.fromUnknown({
            TACT_AUTH_SECRET: "secret",
            ...(value !== undefined && { TACT_REVIEWER_LOGIN: value }),
          }),
        )
      assert.strictEqual((yield* read(`${phone}:${code}`)).reviewer?.phone, phone)
      // GitHub hands over an empty text for a secret that is not set.
      for (const off of [undefined, ""]) assert.isUndefined((yield* read(off)).reviewer)
      for (const wrong of [phone, `${phoneOf(1)}:${code}`, `+48100000007:${code}`, `${phone}:1`]) {
        const error = yield* Effect.flip(read(wrong))
        assert.notInclude(String(error), wrong)
      }
    }),
  )
})

describe("the demo account", () => {
  it("has people whose profiles the app allows", () => {
    for (const person of [REVIEWER, ...DEMO_PEOPLE]) {
      Schema.decodeUnknownSync(ProfileDetails)({ ...person, wantsToMeet: ["woman"] })
      assert.isNull(nameProblem(person.name), person.name)
    }
  })

  it("has a photo and a voice message that the app could have sent", () => {
    for (const { jpeg, width, height } of Object.values(demoPhotos)) {
      const { bytes, ...size } = cleanJpeg(Buffer.from(jpeg, "base64")) ?? assert.fail()
      assert.deepStrictEqual(size, { width, height })
    }
    for (const { mp4, seconds, bars } of Object.values(demoVoices)) {
      const allowed = { ...CLIP_SECONDS.voice, onlySound: true }
      assert.strictEqual(cleanMp4(Buffer.from(mp4, "base64"), allowed)?.seconds, seconds)
      Schema.decodeUnknownSync(LoudnessBars)(bars)
    }
  })

  it.effect("gives the reviewers some diamonds, and as many again after the next sign-in", () =>
    Effect.gen(function* () {
      const { likes, purse, review, seenIn } = yield* start
      const me = yield* review
      const balance = Effect.map(purse.look(me.id), ({ balance }) => balance)
      const full = yield* balance
      assert.isAbove(full, 1)
      const to = (yield* seenIn(me.id))[0] as UserId
      const note = { id: MessageId.make(crypto.randomUUID()), text: "Hello" }
      yield* likes.sendNote(me, to, note)
      assert.strictEqual(yield* balance, full - 1)
      yield* review
      assert.strictEqual(yield* balance, full)
    }),
  )

  it.effect("is ready to use, and never meets real people", () =>
    Effect.gen(function* () {
      const {
        accounts,
        badges,
        invites,
        likes,
        opened,
        photos,
        played,
        realPerson,
        review,
        seenIn,
      } = yield* start
      const ania = yield* realPerson
      const me = yield* review
      assert.deepStrictEqual(yield* seenIn(ania), [])
      assert.deepInclude(yield* accounts.look(me.id), {
        name: REVIEWER.name,
        next: null,
        hasProfile: true,
      })
      assert.strictEqual((yield* accounts.look(me.id)).faceCheck.state, "passed")
      assert.lengthOf([...opened], DEMO_CHATS.length)
      assert.lengthOf([...played], DEMO_CHATS.length)
      const met = [...DEMO_CHATS.map((chat) => chat.with.id), JOINED.id]
      const feed = yield* seenIn(me.id)
      assert.sameMembers(
        feed,
        DEMO_PEOPLE.map(({ id }) => id).filter((id) => !met.includes(id)),
      )
      const waiting = yield* invites.waiting(me.id)
      assert.deepEqual(
        waiting.map(({ id }) => id),
        [JOINED.id],
      )
      // Whoever likes them comes first.
      assert.sameMembers(
        feed.slice(0, LIKING.length),
        LIKING.map(({ id }) => id),
      )
      assert.lengthOf(yield* photos.listFor(feed[0] as UserId, "others"), 1)
      const badgesOf = yield* badges.earnedBy([me.id, ...feed])
      for (const { id, badges: has } of [{ ...REVIEWER, id: me.id }, ...LIKING]) {
        assert.sameMembers([...(badgesOf.get(id) ?? [])], [...has])
      }
      const asked = [...played.values()].flat().flatMap(([, step]) => {
        return step._tag === "AskForDate" ? [step.startsAt] : []
      })
      const now = yield* Clock.currentTimeMillis
      assert.lengthOf(asked, 1)
      for (const at of asked) assert.isTrue(at > now && at < now + 5 * 24 * 60 * 60 * 1000)
      const match = yield* likes.like(me, feed[0] as UserId)
      assert.strictEqual(match?.peer.name, LIKING.find(({ id }) => id === feed[0])?.name)
      assert.isNull(yield* likes.like(me, feed.at(-1) as UserId))

      // Also after days without anyone signing in.
      yield* TestClock.adjust("5 days")
      assert.lengthOf(yield* seenIn(me.id), feed.length - 2)
    }),
  )

  it.effect("can't reach real people with diamonds, blocks or reports, or be reached", () =>
    Effect.gen(function* () {
      const { blocks, count, likes, purse, realPerson, reports, review, seenIn } = yield* start
      const ania = { id: yield* realPerson, name: "Ania" }
      const me = yield* review
      yield* seenIn(ania.id)
      yield* seenIn(me.id)
      const demoPerson = LIKING[0]?.id as UserId
      for (const [from, to] of [
        [ania, demoPerson],
        [ania, me.id],
        [me, ania.id],
      ] as const) {
        const purchase = { _tag: "StandIn", id: crypto.randomUUID(), pack: "diamonds5" } as const
        const { balance } = yield* purse.buy(from.id, purchase)
        const note = { id: MessageId.make(crypto.randomUUID()), text: "Hello" }
        const refused = yield* Effect.flip(likes.sendNote(from, to, note))
        assert.strictEqual(refused.reason, "notPossible")
        assert.strictEqual((yield* purse.look(from.id)).balance, balance)
        yield* blocks.add(from.id, to)
        yield* reports.add(from.id, { about: to, reason: "fake", note: "" })
      }
      assert.strictEqual(yield* count("blocks"), 0)
      assert.strictEqual(yield* count("reports"), 0)
    }),
  )

  it.effect("is as before after the next sign-in, whatever a reviewer did", () =>
    Effect.gen(function* () {
      const { accounts, blocks, count, feeds, likes, opened, photos, review, seenIn } = yield* start
      const me = yield* review
      const feed = yield* seenIn(me.id)
      const picks = yield* count("badge_picks")
      yield* blocks.add(me.id, feed[0] as UserId)
      assert.lengthOf(yield* blocks.list(me.id), 1)
      for (const id of feed) yield* likes.like(me, id)
      yield* accounts.setName(yield* accounts.look(me.id), "Someone")
      yield* feeds.setSeenBy(me.id, "nobody")
      for (const { id } of yield* photos.listFor(me.id, "owner")) yield* photos.remove(me.id, id)
      yield* accounts.withdrawConsent(yield* accounts.look(me.id))

      yield* TestClock.adjust("1 minute")
      assert.strictEqual((yield* review).id, me.id)
      const now = yield* accounts.look(me.id)
      assert.strictEqual(now.name, REVIEWER.name)
      assert.isNull(now.consent?.withdrawnAt)
      assert.lengthOf(yield* photos.listFor(me.id, "others"), 1)
      assert.sameMembers(yield* seenIn(me.id), feed)
      assert.lengthOf(yield* blocks.list(me.id), 0)
      assert.lengthOf([...opened], DEMO_CHATS.length)
      assert.strictEqual(yield* count("profiles"), DEMO_PEOPLE.length + 1)
      assert.strictEqual(yield* count("badge_picks"), picks)
      assert.strictEqual(yield* count("photos"), DEMO_PEOPLE.length + 1)

      // Apple's reviewers try deleting. The number doesn't rest, so the next one gets in.
      yield* accounts.deleteAccount(me.id)
      const next = yield* review
      assert.notStrictEqual(next.id, me.id)
      assert.sameMembers(yield* seenIn(next.id), feed)
    }),
  )

  it.effect("can report made-up people, who then go away without a case", () =>
    Effect.gen(function* () {
      const { blocks, moderation, reports, review, seenIn } = yield* start
      const { id } = yield* review
      const about = (yield* seenIn(id))[0] as UserId
      yield* reports.add(id, { about, reason: "threats", note: "" })
      assert.lengthOf((yield* moderation.queue).cases, 0)
      assert.lengthOf(yield* blocks.list(id), 1)
    }),
  )
})
