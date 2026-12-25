import { assert, describe, it } from "@effect/vitest"
import {
  APPEAL_WITHIN,
  Blur,
  MATCHING_CONSENT,
  MAX_PHOTOS,
  PHOTOS_A_DAY,
  PhotoId,
  type PhotoRefusal,
} from "@tact/api"
import { Clock, Duration, Effect, Ref, Schema } from "effect"
import { TestClock } from "effect/testing"
import { cleanJpeg, LONGEST_SIDE } from "../src/profiles/jpeg.ts"
import { phoneOf, startAccounts } from "./startAccounts.ts"
import { SECRET_PLACE, TEST_BLUR, testJpeg } from "./testJpeg.ts"

const newPhotoId = () => PhotoId.make(crypto.randomUUID())
const textOf = (bytes: Uint8Array) => Buffer.from(bytes).toString("latin1")

const start = Effect.gen(function* () {
  const all = yield* startAccounts()
  const { accounts, photos, signInWith, phoneProof } = all
  const signUp = Effect.fnUntraced(function* (n: number) {
    const { me } = yield* signInWith(yield* phoneProof(phoneOf(n)))
    yield* accounts.setBirthDate(me, "1995-04-23")
    yield* accounts.setName(me, "Ania")
    const consent = { version: MATCHING_CONSENT.version, language: "en" } as const
    return yield* accounts.setMatching(me, { sex: "woman", wantsToMeet: ["man"], consent })
  })
  const load = (path: string) => {
    const url = new URL(path, "http://tact")
    return photos.open(PhotoId.make(url.pathname.split("/")[2] ?? ""), url.searchParams)
  }
  const refusal = (n: Parameters<typeof photos.add>) =>
    Effect.map(Effect.flip(photos.add(...n)), ({ reason }): PhotoRefusal => reason)
  return { ...all, signUp, load, refusal, ania: yield* signUp(1) }
})

describe("cleaning a photo", () => {
  it("takes out the place and whatever follows the picture, and keeps the colors", () => {
    const clean = cleanJpeg(testJpeg(1200, 1600, [...Buffer.from("a hidden video")]))
    assert.deepInclude(clean, { width: 1200, height: 1600 })
    const text = textOf(clean?.bytes ?? new Uint8Array())
    assert.include(text, "ICC_PROFILE")
    for (const gone of [SECRET_PLACE, "Exif", "MPF", "video"]) assert.notInclude(text, gone)
    assert.isTrue(text.endsWith("\x01\x02\xff\x00\x03\xff\xd0\x04\xff\xd9"))
    // Cleaning again changes nothing.
    assert.deepStrictEqual(cleanJpeg(clean?.bytes ?? new Uint8Array()), clean)
  })

  it("refuses everything that is no complete JPEG", () => {
    const whole = testJpeg()
    assert.isNull(cleanJpeg(new Uint8Array()))
    assert.isNull(cleanJpeg(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4])))
    for (let length = 0; length < whole.length; length++) {
      assert.isNull(cleanJpeg(whole.slice(0, length)), `cut at ${length}`)
    }
  })

  it("refuses a picture that would be too large for a phone, or says two sizes", () => {
    assert.isNotNull(cleanJpeg(testJpeg(LONGEST_SIDE, 1000)))
    assert.isNull(cleanJpeg(testJpeg(LONGEST_SIDE + 1, 1000)))
    assert.isNull(cleanJpeg(testJpeg(1000, 65_535)))
    const whole = testJpeg()
    const frame = whole.indexOf(0xc0) - 1
    const twoSizes = [...whole.slice(0, frame + 13), ...whole.slice(frame)]
    assert.isNull(cleanJpeg(Uint8Array.from(twoSizes)))
  })
})

describe("the blur of a photo", () => {
  const isBlur = Schema.is(Blur)

  it("is taken only when every phone can draw it", () => {
    // Upright, wide, and without a picture that would be large enough.
    assert.isTrue(isBlur(TEST_BLUR))
    assert.isTrue(isBlur("ztYFBAC8+5pZZkRUlbnMsMUKSQ=="))
    const bytes = Buffer.from(TEST_BLUR, "base64")
    for (let length = 0; length < bytes.length; length++) {
      assert.isFalse(isBlur(bytes.subarray(0, length).toString("base64")), `cut at ${length}`)
    }
    assert.isFalse(isBlur(Buffer.concat([bytes, bytes]).toString("base64")))
    // It says that it has no width.
    const flat = Buffer.from(bytes)
    flat[3] = (flat[3] ?? 0) & ~7
    assert.isFalse(isBlur(flat.toString("base64")))
    assert.isFalse(isBlur("<not base64>"))
  })

  it.effect("goes where the photo goes, and nowhere else", () =>
    Effect.gen(function* () {
      const { photos, ania, signUp } = yield* start
      const { id } = yield* photos.add(ania.id, newPhotoId(), testJpeg(), TEST_BLUR)
      const blurs = (viewer: "owner" | "others") =>
        Effect.map(photos.listFor(ania.id, viewer), (all) => all.map(({ blur }) => blur))
      assert.deepStrictEqual(yield* blurs("others"), [TEST_BLUR])
      yield* photos.decide(id, "refused")
      assert.deepStrictEqual(yield* blurs("others"), [])
      assert.deepStrictEqual(yield* blurs("owner"), [TEST_BLUR])

      // Someone else can't add one.
      const older = yield* photos.add(ania.id, newPhotoId(), testJpeg())
      const other = yield* signUp(2)
      yield* photos.blur(other.id, older.id, TEST_BLUR)
      assert.deepStrictEqual(yield* blurs("others"), [null])
    }).pipe(Effect.scoped),
  )
})

describe("photos", () => {
  it.effect("three at most, the first is the main one until another takes over", () =>
    Effect.gen(function* () {
      const { photos, profiles, ania, refusal } = yield* start
      const ids = Array.from({ length: MAX_PHOTOS }, newPhotoId)
      for (const id of ids) yield* photos.add(ania.id, id, testJpeg())
      assert.strictEqual(yield* refusal([ania.id, newPhotoId(), testJpeg()]), "noRoom")
      const order = Effect.map(profiles.mine(ania.id), (mine) => mine.photos.map(({ id }) => id))
      assert.deepStrictEqual(yield* order, ids)

      const [first, second, third] = ids as [PhotoId, PhotoId, PhotoId]
      yield* photos.makeMain(ania.id, third)
      assert.deepStrictEqual(yield* order, [third, first, second])
      yield* photos.remove(ania.id, first)
      const added = yield* photos.add(ania.id, newPhotoId(), testJpeg())
      assert.deepStrictEqual(yield* order, [third, second, added.id])

      yield* photos.order(ania.id, [added.id, third, second])
      assert.deepStrictEqual(yield* order, [added.id, third, second])
      // One that was added meanwhile, or that someone else has, changes nothing for the rest.
      yield* photos.order(ania.id, [second, newPhotoId()])
      assert.deepStrictEqual(yield* order, [second, added.id, third])
    }).pipe(Effect.scoped),
  )

  it.effect("the same photo sent twice is one photo, and nobody can take over its id", () =>
    Effect.gen(function* () {
      const { photos, pictures, ania, signUp, refusal, count } = yield* start
      const id = newPhotoId()
      yield* photos.add(ania.id, id, testJpeg())
      const before = pictures.get(id)
      yield* photos.add(ania.id, id, testJpeg(800, 800))
      assert.strictEqual(yield* count("photos"), 1)
      assert.strictEqual(pictures.get(id), before)

      const other = yield* signUp(2)
      assert.strictEqual(yield* refusal([other.id, id, testJpeg()]), "noRoom")
      yield* photos.remove(other.id, id)
      yield* photos.makeMain(other.id, id)
      yield* photos.order(other.id, [id])
      assert.strictEqual(yield* count("photos"), 1)
    }).pipe(Effect.scoped),
  )

  it.effect("a photo that waits for its check can't be swapped for another", () =>
    Effect.gen(function* () {
      const { photos, pictures, ania, verdict, refusal } = yield* start
      const id = newPhotoId()
      yield* Ref.set(verdict, "checking")
      yield* photos.add(ania.id, id, testJpeg())
      const first = pictures.get(id)
      assert.strictEqual(yield* refusal([ania.id, id, testJpeg(800, 800)]), "noRoom")
      assert.deepStrictEqual(pictures.get(id), first)
      // The same one may come again, after an answer that was lost.
      yield* Ref.set(verdict, "shown")
      assert.strictEqual((yield* photos.add(ania.id, id, testJpeg())).state, "shown")
      assert.deepStrictEqual(pictures.get(id), first)
    }).pipe(Effect.scoped),
  )

  it.effect("a photo sent twice at the same time keeps its picture", () =>
    Effect.gen(function* () {
      const { photos, pictures, ania, count } = yield* start
      const id = newPhotoId()
      const twice = [photos.add(ania.id, id, testJpeg()), photos.add(ania.id, id, testJpeg())]
      const added = yield* Effect.all(twice, { concurrency: "unbounded" })
      assert.deepStrictEqual(
        added.map(({ state }) => state),
        ["shown", "shown"],
      )
      assert.strictEqual(yield* count("photos"), 1)
      assert.isTrue(pictures.has(id))
    }).pipe(Effect.scoped),
  )

  it.effect("lists of others leave out who withdrew the consent or was closed", () =>
    Effect.gen(function* () {
      const { accounts, photos, sql, ania } = yield* start
      yield* photos.add(ania.id, newPhotoId(), testJpeg(), TEST_BLUR)
      const listed = Effect.map(photos.listForAll([ania.id]), (all) => all.has(ania.id))
      assert.isTrue(yield* listed)
      yield* sql`UPDATE profiles SET closed_by = 'a-decision' WHERE user_id = ${ania.id}`
      assert.isFalse(yield* listed)
      yield* sql`UPDATE profiles SET closed_by = NULL WHERE user_id = ${ania.id}`
      yield* accounts.withdrawConsent(yield* accounts.look(ania.id))
      assert.isFalse(yield* listed)
    }).pipe(Effect.scoped),
  )

  it.effect("refuses small ones, broken ones, and too many on one day", () =>
    Effect.gen(function* () {
      const { photos, ania, refusal, count } = yield* start
      assert.strictEqual(yield* refusal([ania.id, newPhotoId(), testJpeg(200, 900)]), "tooSmall")
      const broken = testJpeg().slice(0, 60)
      assert.strictEqual(yield* refusal([ania.id, newPhotoId(), broken]), "unreadable")
      for (let n = 0; n < PHOTOS_A_DAY; n++) {
        const { id } = yield* photos.add(ania.id, newPhotoId(), testJpeg())
        yield* photos.remove(ania.id, id)
      }
      assert.strictEqual(yield* refusal([ania.id, newPhotoId(), testJpeg()]), "tooManyToday")
      assert.strictEqual(yield* count("photos"), 0)
      yield* TestClock.adjust("1 day")
      yield* photos.add(ania.id, newPhotoId(), testJpeg())
    }).pipe(Effect.scoped),
  )

  it.effect("others see only what passed the check, the owner sees all", () =>
    Effect.gen(function* () {
      const { photos, ania, verdict, load } = yield* start
      const id = newPhotoId()
      yield* Ref.set(verdict, "checking")
      yield* photos.add(ania.id, id, testJpeg())
      const states = (viewer: "owner" | "others") =>
        Effect.map(photos.listFor(ania.id, viewer), (all) => all.map(({ state }) => state))
      assert.deepStrictEqual(yield* states("others"), [])
      yield* photos.askPerson(ania.id, id)
      assert.deepStrictEqual(yield* states("owner"), ["checking"])

      yield* photos.decide(id, "blurred")
      assert.deepStrictEqual(yield* states("others"), ["blurred"])
      const [shown] = yield* photos.listFor(ania.id, "others")
      assert.isNotNull(yield* load(shown?.path ?? ""))

      // Refused later: the address that others already have stops working.
      yield* photos.decide(id, "refused")
      assert.isNull(yield* load(shown?.path ?? ""))
      const [own] = yield* photos.listFor(ania.id, "owner")
      assert.isNotNull(yield* load(own?.path ?? ""))
      yield* photos.askPerson(ania.id, id)
      assert.deepStrictEqual(yield* states("owner"), ["asked"])
      assert.deepStrictEqual(yield* states("others"), [])
    }).pipe(Effect.scoped),
  )

  it.effect("a refused one goes once it is too late to ask for another look", () =>
    Effect.gen(function* () {
      const { photos, ania, verdict, pictures } = yield* start
      const [refused, asked] = [newPhotoId(), newPhotoId()]
      yield* Ref.set(verdict, "refused")
      for (const id of [refused, asked]) yield* photos.add(ania.id, id, testJpeg())
      yield* photos.askPerson(ania.id, asked)
      yield* TestClock.adjust(Duration.subtract(APPEAL_WITHIN, Duration.minutes(1)))
      yield* photos.cleanUp
      assert.lengthOf(yield* photos.listFor(ania.id, "owner"), 2)
      yield* TestClock.adjust("1 minute")
      yield* photos.cleanUp
      const left = yield* photos.listFor(ania.id, "owner")
      assert.deepStrictEqual(
        left.map(({ id }) => id),
        [asked],
      )
      assert.isFalse(pictures.has(refused))
    }).pipe(Effect.scoped),
  )

  it.effect("an address can't be made up or changed, and ends after two days", () =>
    Effect.gen(function* () {
      const { photos, ania, load } = yield* start
      yield* photos.add(ania.id, newPhotoId(), testJpeg())
      const [photo] = yield* photos.listFor(ania.id, "others")
      const path = photo?.path ?? ""
      assert.notInclude(textOf((yield* load(path)) ?? new Uint8Array()), SECRET_PLACE)
      assert.isNull(yield* load(path.replace("for=others", "for=owner")))
      assert.isNull(yield* load(path.replace(/until=\d/, "until=9")))
      assert.isNull(yield* load(path.replace(/key=.*/, "")))
      assert.isNull(yield* load(path.replace(photo?.id ?? "", newPhotoId())))
      yield* TestClock.adjust("2 days")
      assert.isNull(yield* load(path))
    }).pipe(Effect.scoped),
  )

  it.effect("the pictures go with the photo and with the account, also after a failure", () =>
    Effect.gen(function* () {
      const { accounts, photos, ania, pictures, picturesDown, count } = yield* start
      const [first, second] = [newPhotoId(), newPhotoId()]
      yield* photos.add(ania.id, first, testJpeg())
      yield* photos.add(ania.id, second, testJpeg())
      yield* photos.remove(ania.id, first)
      assert.deepStrictEqual([...pictures.keys()], [second])

      yield* Ref.set(picturesDown, true)
      yield* accounts.deleteAccount(ania.id)
      yield* photos.deleteFiles(ania.id)
      assert.strictEqual(yield* count("photos"), 0)
      assert.strictEqual(pictures.size, 1)
      yield* Ref.set(picturesDown, false)
      yield* photos.cleanUp
      assert.strictEqual(pictures.size, 0)
      assert.strictEqual(yield* count("photo_files_to_delete"), 0)
    }).pipe(Effect.scoped),
  )

  it.effect("a photo removed while on its way leaves no picture", () =>
    Effect.gen(function* () {
      const { photos, ania, pictures, count, sql } = yield* start
      // Removed at the last moment.
      yield* sql`
        CREATE TRIGGER gone BEFORE UPDATE OF state ON photos
        BEGIN DELETE FROM photos WHERE id = OLD.id; END`
      yield* Effect.exit(photos.add(ania.id, newPhotoId(), testJpeg()))
      assert.strictEqual(yield* count("photos"), 0)
      assert.strictEqual(pictures.size, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("a photo whose picture never arrived makes room again", () =>
    Effect.gen(function* () {
      const { photos, ania, count, sql, verdict } = yield* start
      yield* Ref.set(verdict, "checking")
      const waiting = newPhotoId()
      yield* photos.add(ania.id, waiting, testJpeg())
      const now = yield* Clock.currentTimeMillis
      yield* sql`
        INSERT INTO photos (id, user_id, place, state, added_at)
        VALUES (${newPhotoId()}, ${ania.id}, 9, 'checking', ${now})`
      yield* photos.cleanUp
      // It may still be on its way.
      assert.strictEqual(yield* count("photos"), 2)
      yield* TestClock.adjust("2 hours")
      yield* photos.cleanUp
      const left = yield* photos.listFor(ania.id, "owner")
      assert.deepStrictEqual(
        left.map(({ id }) => id),
        [waiting],
      )
    }).pipe(Effect.scoped),
  )

  it.effect("a photo whose picture could not be stored is not on the profile", () =>
    Effect.gen(function* () {
      const { photos, ania, picturesDown, count } = yield* start
      yield* Ref.set(picturesDown, true)
      yield* Effect.exit(photos.add(ania.id, newPhotoId(), testJpeg()))
      assert.strictEqual(yield* count("photos"), 0)
    }).pipe(Effect.scoped),
  )
})

describe("the profile", () => {
  it.effect("starts empty and changes only what is sent", () =>
    Effect.gen(function* () {
      const { profiles, ania } = yield* start
      const empty = yield* profiles.mine(ania.id)
      assert.deepInclude(empty, { photos: [], sign: "taurus" })
      assert.deepStrictEqual(empty.details, {
        sex: "woman",
        wantsToMeet: ["man"],
        look: "burgundy",
        line: "",
        tastes: [],
        hereFor: null,
        languages: [],
        drinking: null,
        height: null,
        showsSign: false,
        hiddenBadges: [],
      })
      yield* profiles.save(ania.id, { line: "Tea?", tastes: ["humor", "kisses"], height: 172 })
      yield* profiles.save(ania.id, { showsSign: true, languages: ["pl", "ka"] })
      const { details } = yield* profiles.save(ania.id, {
        height: null,
        wantsToMeet: ["man", "woman"],
      })
      assert.deepStrictEqual(details, {
        ...empty.details,
        wantsToMeet: ["man", "woman"],
        line: "Tea?",
        tastes: ["humor", "kisses"],
        languages: ["pl", "ka"],
        showsSign: true,
      })
      yield* profiles.save(ania.id, {})
    }).pipe(Effect.scoped),
  )

  it.effect("shows its line and tastes in a chat, unless the consent is taken back", () =>
    Effect.gen(function* () {
      const { accounts, profiles, ania } = yield* start
      yield* profiles.save(ania.id, {
        line: "Tea?",
        tastes: ["humor"],
        hereFor: "longTerm",
        height: 172,
      })
      const about = Effect.map(profiles.aboutAll([ania.id]), (all) => all.get(ania.id))
      assert.deepStrictEqual(yield* about, { line: "Tea?", tastes: ["humor"], hereFor: "longTerm" })
      yield* accounts.withdrawConsent(ania)
      assert.isUndefined(yield* about)
    }).pipe(Effect.scoped),
  )

  it.effect("is finished with one photo and a reason to be here", () =>
    Effect.gen(function* () {
      const { accounts, profiles, photos, ania, verdict } = yield* start
      const missing = Effect.map(Effect.flip(profiles.finish(ania.id)), (error) => error.missing)
      assert.strictEqual(yield* missing, "photo")
      yield* Ref.set(verdict, "refused")
      const refused = yield* photos.add(ania.id, newPhotoId(), testJpeg())
      assert.strictEqual(yield* missing, "photo")
      yield* photos.decide(refused.id, "shown")
      assert.strictEqual(yield* missing, "hereFor")
      yield* profiles.save(ania.id, { hereFor: "longTerm" })
      assert.isFalse((yield* accounts.look(ania.id)).hasProfile)
      yield* profiles.finish(ania.id)
      assert.isTrue((yield* accounts.look(ania.id)).hasProfile)
    }).pipe(Effect.scoped),
  )
})
