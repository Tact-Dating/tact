import { type Filters, MATCHING_CONSENT, PhotoId, type Sex, type UserId } from "@tact/api"
import { Effect } from "effect"
import { SCORE_SINCE_CONSENT } from "../src/feed/score.ts"
import { phoneOf, startAccounts } from "./startAccounts.ts"
import { testJpeg } from "./testJpeg.ts"

/** Marek, and a way to add others who are ready to be seen. */
const startWith = Effect.fnUntraced(function* (withScores: boolean) {
  const all = yield* startAccounts()
  const { accounts, phoneProof, photos, profiles, feeds, signInWith, sql } = all
  let last = 0
  /** Someone who is ready to be seen, unless a step is left out. */
  const join = Effect.fnUntraced(function* (
    sex: Sex,
    wantsToMeet: Filters["wantsToMeet"],
    over: { born?: string; face?: boolean; photo?: boolean } = {},
  ) {
    const { me } = yield* signInWith(yield* phoneProof(phoneOf(++last)))
    const id = me.id
    const name = sex === "man" ? "Marek" : "Ania"
    yield* accounts.setBirthDate(me, over.born ?? "1995-04-23")
    yield* accounts.setName(me, name)
    const consent = { version: MATCHING_CONSENT.version, language: "en" } as const
    const signedUp = yield* accounts.setMatching(me, { sex, wantsToMeet, consent })
    if (!withScores) {
      yield* sql`UPDATE consents SET version = ${SCORE_SINCE_CONSENT - 1}
        WHERE user_id = ${id} AND about = 'matching'`
    }
    if (over.face !== false) yield* accounts.passFaceCheck(signedUp, { _tag: "OnPhone" })
    const photo = PhotoId.make(crypto.randomUUID())
    yield* photos.add(id, photo, testJpeg())
    yield* profiles.save(id, { hereFor: "longTerm" })
    yield* profiles.finish(id)
    if (over.photo === false) yield* photos.remove(id, photo)
    yield* feeds.wasHere(id)
    return { id, name, me: signedUp }
  })
  const seenIn = (id: UserId) =>
    Effect.map(feeds.open(id), ({ people }) => people.map((person) => person.id))
  const women = (count: number) =>
    Effect.forEach(Array.from({ length: count }), () => join("woman", ["man"]))
  return { ...all, join, seenIn, women, marek: yield* join("man", ["woman"]) }
})

/** They agreed to older words that don't name the order, so there is no hidden score. */
export const startFeed = startWith(false)
/** The same with the hidden score, which changes the order. */
export const startFeedWithScores = startWith(true)
