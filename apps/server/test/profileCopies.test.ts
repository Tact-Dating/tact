import { assert, describe, it } from "@effect/vitest"
import { MATCHING_CONSENT, PhotoId, type UserId } from "@tact/api"
import { Duration, Effect, Ref } from "effect"
import { TestClock } from "effect/testing"
import { COPIES_STAY } from "../src/chat/ChatCopies.ts"
import { phoneOf, startAccounts } from "./startAccounts.ts"
import { testJpeg } from "./testJpeg.ts"
import { longVideo } from "./testVideo.ts"

const newId = () => PhotoId.make(crypto.randomUUID())
const consent = { version: MATCHING_CONSENT.version, language: "en" } as const
const LINE = "Board games and long walks"

/** Someone whom others can see, with two photos, one of them refused, and a video. */
const start = Effect.gen(function* () {
  const all = yield* startAccounts()
  const { accounts, photos, profiles, profileCopies, verdict } = all
  const { me } = yield* all.signInWith(yield* all.phoneProof(phoneOf(1)))
  yield* accounts.setBirthDate(me, "1995-04-23")
  yield* accounts.setName(me, "Ania")
  yield* accounts.setMatching(me, { sex: "woman", wantsToMeet: ["man"], consent })
  const [photo, refused, video] = [newId(), newId(), newId()]
  yield* photos.add(me.id, photo, testJpeg())
  yield* photos.addVideo(me.id, video, "aboutMe", longVideo())
  yield* photos.caption(me.id, video, [{ from: 0, to: 1, text: "Hello" }])
  yield* Ref.set(verdict, "refused")
  yield* photos.add(me.id, refused, testJpeg())
  yield* profiles.save(me.id, { line: LINE, hereFor: "date", tastes: ["cuddles"] })
  yield* profiles.finish(me.id)
  /** Like the app does it. */
  const leave = (id: UserId) =>
    Effect.andThen(profileCopies.keep(id), accounts.deleteAccount(id)).pipe(
      Effect.andThen(photos.deleteFiles(id)),
    )
  return { ...all, me, photo, refused, video, leave }
})

describe("the copy of a deleted profile", () => {
  it.effect("has what others saw and the login, and nothing else", () =>
    Effect.gen(function* () {
      const { me, photo, refused, video, leave, pictures, profileCopies, copyFiles, sql } =
        yield* start
      const shown = { photo: pictures.get(photo), video: pictures.get(video) }
      yield* leave(me.id)
      assert.strictEqual(pictures.size, 0)

      const { deletedAt: _, ...kept } = (yield* profileCopies.open(me.id)) ?? { deletedAt: 0 }
      assert.deepStrictEqual(kept, {
        name: "Ania",
        age: (kept as { age: number }).age,
        line: LINE,
        files: [
          { id: photo, length: null, captions: [] },
          {
            id: video,
            length: shown.video?.length ?? 0,
            captions: [{ from: 0, to: 1, text: "Hello" }],
          },
        ],
      })
      assert.deepStrictEqual(yield* profileCopies.loginsOf(me.id), [
        { kind: "phone", id: phoneOf(1), label: "+48 ••• ••• 001" },
      ])
      for (const [id, was] of [
        [photo, shown.photo],
        [video, shown.video],
      ] as const) {
        const file = yield* profileCopies.file(me.id, id)
        assert.isTrue(Buffer.from(file ?? []).equals(was ?? new Uint8Array(1)))
      }
      assert.isNull(yield* profileCopies.file(me.id, refused))

      const rows = JSON.stringify(yield* sql`SELECT * FROM profile_copies`)
      const stored = [...copyFiles.files.values()].map((file) => Buffer.from(file).toString())
      assert.notInclude(rows, "Ania")
      // Four letters alone turn up by chance in ten million encrypted bytes, about once in 450 runs.
      for (const readable of [phoneOf(1), `"name":"Ania"`, LINE]) {
        for (const text of [rows, ...stored]) assert.notInclude(text, readable)
      }
    }).pipe(Effect.scoped),
  )

  it.effect("is found by the login, held for a case, and goes after 90 days", () =>
    Effect.gen(function* () {
      const { me, leave, logins, profileCopies, copyFiles, count } = yield* start
      yield* leave(me.id)
      // The logins don't rest any more.
      yield* TestClock.adjust("40 days")
      yield* logins.cleanUp
      assert.deepStrictEqual(yield* logins.peopleWith(phoneOf(1)), [me.id])
      assert.deepStrictEqual(yield* logins.peopleWith(phoneOf(2)), [])

      assert.isTrue(yield* profileCopies.hold(me.id, "Test", "A case"))
      yield* TestClock.adjust(COPIES_STAY)
      yield* TestClock.adjust("2 days")
      yield* profileCopies.cleanUp
      assert.isNotNull(yield* profileCopies.open(me.id))
      assert.isTrue(yield* profileCopies.release(me.id))
      yield* profileCopies.cleanUp
      assert.isNull(yield* profileCopies.open(me.id))
      assert.strictEqual(copyFiles.files.size, 0)
      assert.strictEqual(yield* count("profile_copies"), 0)
    }).pipe(Effect.scoped),
  )

  it.effect("stays until its time is over, and files without a row go that day", () =>
    Effect.gen(function* () {
      const { me, leave, profileCopies, copyFiles, sql } = yield* start
      yield* leave(me.id)
      yield* TestClock.adjust(Duration.subtract(COPIES_STAY, Duration.minutes(1)))
      yield* profileCopies.cleanUp
      assert.isNotNull(yield* profileCopies.open(me.id))
      yield* sql`DELETE FROM profile_copies`
      yield* TestClock.adjust("1 day")
      yield* profileCopies.cleanUp
      assert.strictEqual(copyFiles.files.size, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("counts from the day the consent was withdrawn", () =>
    Effect.gen(function* () {
      const { me, accounts, leave, profileCopies, count } = yield* start
      yield* accounts.withdrawConsent(me)
      yield* TestClock.adjust("60 days")
      yield* leave(me.id)
      yield* TestClock.adjust("29 days")
      yield* profileCopies.cleanUp
      assert.strictEqual(yield* count("profile_copies"), 1)
      yield* TestClock.adjust("1 day")
      yield* profileCopies.cleanUp
      assert.strictEqual(yield* count("profile_copies"), 0)
    }).pipe(Effect.scoped),
  )

  it.effect("is not made of someone nobody ever saw", () =>
    Effect.gen(function* () {
      const { me, leave, copyFiles, count, sql } = yield* start
      yield* sql`UPDATE profiles SET set_up_at = NULL`
      yield* leave(me.id)
      assert.strictEqual(yield* count("profile_copies"), 0)
      assert.strictEqual(copyFiles.files.size, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("never stops anyone from leaving", () =>
    Effect.gen(function* () {
      const { me, leave, copyFiles, count, pictures } = yield* start
      copyFiles.isDown = true
      yield* leave(me.id)
      assert.strictEqual(yield* count("profiles"), 0)
      assert.strictEqual(pictures.size, 0)
    }).pipe(Effect.scoped),
  )
})
