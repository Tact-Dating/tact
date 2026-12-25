import { assert, describe, it } from "@effect/vitest"
import { MATCHING_CONSENT, NewCaptions, PhotoId, UserId } from "@tact/api"
import { Effect, Ref, Schema, Stream } from "effect"
import { TestClock } from "effect/testing"
import { cleanMp4 } from "../src/profiles/mp4.ts"
import { VIDEO_PART } from "../src/profiles/PhotoFiles.ts"
import { rangeOf } from "../src/profiles/photoRoutes.ts"
import { phoneOf, startAccounts } from "./startAccounts.ts"
import { testJpeg } from "./testJpeg.ts"
import { longVideo, testVideo } from "./testVideo.ts"

const newId = () => PhotoId.make(crypto.randomUUID())
const textOf = (bytes: Uint8Array | undefined) => Buffer.from(bytes ?? []).toString("latin1")

const start = Effect.gen(function* () {
  const all = yield* startAccounts()
  const { me } = yield* all.signInWith(yield* all.phoneProof(phoneOf(1)))
  yield* all.accounts.setBirthDate(me, "1995-04-23")
  yield* all.accounts.setName(me, "Ania")
  const consent = { version: MATCHING_CONSENT.version, language: "en" } as const
  yield* all.accounts.setMatching(me, { sex: "woman", wantsToMeet: ["man"], consent })
  const load = Effect.fnUntraced(function* (path: string, first = 0, last?: number) {
    const url = new URL(path, "http://tact")
    const id = PhotoId.make(url.pathname.split("/")[2] ?? "")
    const video = yield* all.photos.openVideo(id, url.searchParams)
    if (video === null) return null
    const parts = yield* Stream.runCollect(video.read(first, last ?? video.length - 1))
    return Buffer.concat([...parts])
  })
  return { ...all, me, load }
})

describe("cleaning a video", () => {
  it("empties the place, the title and the dates, and moves nothing", () => {
    const original = testVideo()
    for (const secret of ["loci", "Secret place"]) assert.include(textOf(original), secret)
    const clean = cleanMp4(original)
    assert.strictEqual(clean?.seconds, 8)
    assert.strictEqual(clean?.bytes.length, original.length)
    const text = textOf(clean?.bytes)
    for (const secret of ["loci", "Secret place", "udta"]) assert.notInclude(text, secret)
    const at = textOf(original).indexOf("mdat")
    assert.isTrue(
      Buffer.from(original.subarray(at)).equals(clean?.bytes.subarray(at) ?? new Uint8Array()),
    )
    assert.deepStrictEqual(cleanMp4(clean?.bytes ?? new Uint8Array()), clean)
  })

  it("refuses what is no whole video, and other lengths", () => {
    const whole = testVideo()
    assert.isNull(cleanMp4(new Uint8Array()))
    assert.isNull(cleanMp4(testJpeg()))
    for (const length of [7, 40, 900, whole.length - 1]) {
      assert.isNull(cleanMp4(whole.slice(0, length)), `cut at ${length}`)
    }
    const lasting = (seconds: number) => {
      const video = Buffer.from(whole)
      const at = video.indexOf("mvhd") + 4
      video.writeUInt32BE(seconds * video.readUInt32BE(at + 12), at + 16)
      return cleanMp4(video)?.seconds
    }
    assert.deepStrictEqual([0, 1, 30, 31].map(lasting), [undefined, 1, 30, undefined])
    // A third track could hold where someone was.
    const at = textOf(whole).indexOf("soun")
    const other = whole.slice()
    other.set(Buffer.from("meta"), at)
    assert.isNull(cleanMp4(other))
  })
})

describe("the video on a profile", () => {
  it.effect("a new one takes the place of the last, next to the photos", () =>
    Effect.gen(function* () {
      const { photos, profiles, pictures, me } = yield* start
      const [photo, first, second] = [newId(), newId(), newId()]
      yield* photos.add(me.id, photo, testJpeg())
      yield* photos.addVideo(me.id, first, "aboutMe", testVideo())
      yield* TestClock.adjust("1 minute")
      yield* photos.addVideo(me.id, second, "evening", testVideo())
      const mine = yield* profiles.mine(me.id)
      assert.deepStrictEqual(
        mine.photos.map(({ id }) => id),
        [photo],
      )
      assert.deepInclude(mine.video, { id: second, topic: "evening", seconds: 8, state: "shown" })
      assert.sameMembers([...pictures.keys()], [photo, second])
      assert.deepInclude((yield* photos.videosForAll([me.id])).get(me.id), { id: second })

      yield* photos.remove(me.id, second)
      assert.isNull((yield* profiles.mine(me.id)).video)
      assert.deepStrictEqual([...pictures.keys()], [photo])
    }).pipe(Effect.scoped),
  )

  it.effect("captions belong to one video, and lead nobody out of Tact", () =>
    Effect.gen(function* () {
      const { photos, me } = yield* start
      const [first, second] = [newId(), newId()]
      yield* photos.addVideo(me.id, first, "aboutMe", testVideo())
      assert.deepStrictEqual((yield* photos.videoFor(me.id, "owner"))?.captions, [])
      const captions = [{ text: "Hi, I'm Ola.", from: 0.4, to: 2 }]
      yield* photos.caption(UserId.make(`eu_user_${crypto.randomUUID()}`), first, captions)
      assert.deepStrictEqual((yield* photos.videoFor(me.id, "owner"))?.captions, [])
      yield* photos.caption(me.id, first, captions)
      assert.deepStrictEqual((yield* photos.videoFor(me.id, "others"))?.captions, captions)
      yield* TestClock.adjust("1 minute")
      yield* photos.addVideo(me.id, second, "aboutMe", testVideo())
      assert.deepStrictEqual((yield* photos.videoFor(me.id, "others"))?.captions, [])

      const allowed = Schema.is(NewCaptions)
      assert.isTrue(allowed(captions))
      const number = ["call me at 512 34", "56 789"]
      assert.isFalse(allowed(number.map((text) => ({ text, from: 0, to: 1 }))))
      assert.isFalse(allowed([{ text: "too late", from: 31, to: 32 }]))
    }).pipe(Effect.scoped),
  )

  it.effect("a broken one leaves the last one alone", () =>
    Effect.gen(function* () {
      const { photos, picturesDown, me, count } = yield* start
      const { id } = yield* photos.addVideo(me.id, newId(), "aboutMe", testVideo())
      yield* TestClock.adjust("1 minute")
      const refused = photos.addVideo(me.id, newId(), "aboutMe", testJpeg())
      assert.strictEqual((yield* Effect.flip(refused)).reason, "unreadable")
      yield* Ref.set(picturesDown, true)
      yield* Effect.exit(photos.addVideo(me.id, newId(), "aboutMe", testVideo()))
      yield* Ref.set(picturesDown, false)
      assert.strictEqual((yield* photos.videoFor(me.id, "owner"))?.id, id)
      assert.strictEqual(yield* count("photos"), 1)
    }).pipe(Effect.scoped),
  )

  it.effect("others see it only after the check, and it goes with the account", () =>
    Effect.gen(function* () {
      const { accounts, photos, pictures, verdict, me, load } = yield* start
      yield* Ref.set(verdict, "checking")
      const id = newId()
      yield* photos.addVideo(me.id, id, "lookingFor", testVideo())
      assert.isNull(yield* photos.videoFor(me.id, "others"))
      yield* photos.decide(id, "shown")
      const path = (yield* photos.videoFor(me.id, "others"))?.path ?? ""
      assert.isNotNull(yield* load(path))
      assert.isNull(yield* load(path.replace("for=others", "for=owner")))
      yield* photos.decide(id, "refused")
      assert.isNull(yield* load(path))
      yield* photos.askPerson(me.id, id)
      assert.strictEqual((yield* photos.videoFor(me.id, "owner"))?.state, "asked")
      yield* accounts.deleteAccount(me.id)
      yield* photos.deleteFiles(me.id)
      assert.strictEqual(pictures.size, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("can be loaded in any parts", () =>
    Effect.gen(function* () {
      const { photos, me, load } = yield* start
      const whole = longVideo()
      const { path } = yield* photos.addVideo(me.id, newId(), "aboutMe", whole)
      const clean = Buffer.from(cleanMp4(whole)?.bytes ?? [])
      const ranges = [
        [0, 1],
        [VIDEO_PART - 1, VIDEO_PART],
        [500, 2 * VIDEO_PART + 7],
        [0, whole.length - 1],
      ] as const
      for (const [first, last] of ranges) {
        const got = yield* load(path, first, last)
        assert.isTrue(got?.equals(clean.subarray(first, last + 1)), `${first} to ${last}`)
      }
    }).pipe(Effect.scoped),
  )

  it("knows which part a phone means", () => {
    assert.deepStrictEqual(rangeOf(undefined, 100), { first: 0, last: 99, whole: true })
    assert.deepStrictEqual(rangeOf("bytes=0-1", 100), { first: 0, last: 1, whole: false })
    assert.deepStrictEqual(rangeOf("bytes=10-", 100), { first: 10, last: 99, whole: false })
    assert.deepStrictEqual(rangeOf("bytes=90-500", 100), { first: 90, last: 99, whole: false })
    assert.deepStrictEqual(rangeOf("bytes=-5", 100), { first: 95, last: 99, whole: false })
    assert.isNull(rangeOf("bytes=100-", 100))
  })
})
