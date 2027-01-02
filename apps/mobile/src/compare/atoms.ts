import {
  COMPARING_CONSENT,
  FaceCheckExpired,
  type Language,
  type MyProfile,
  type PhotoId,
  type Photo as ProfilePhoto,
  signedFor,
} from "@tact/api"
import { Clock, Duration, Effect } from "effect"
import { Atom } from "effect/reactivity"
import type { Photo } from "react-native-vision-camera"
import { takeAnswer } from "../ahead.ts"
import { myProfileAtom, profileAhead, profileAtom, TactApi } from "../api.ts"
import { notice } from "../errors/notice.ts"
import { attest } from "../face/attest.ts"
import { proveApp } from "../face/proveApp.ts"
import { sessionAtom } from "../session.ts"
import { storage } from "../storage.ts"
import { type Box, comparer } from "./comparer.ts"
import {
  type Candidate,
  type Compared,
  type Comparison,
  candidateOf,
  hasFace,
  nextStep,
  type Step,
  unmatchedOf,
  withFace,
} from "./comparison.ts"
import { openFolder } from "./files.ts"
import { isNew, toCompare } from "./toCompare.ts"

/** Whether this phone can compare a photo of theirs right now. */
export const canCompareAtom = Atom.make((get) => {
  const profile = get(myProfileAtom)
  return (
    comparer !== null &&
    get(sessionAtom)?.me.faceCheck.state === "passed" &&
    profile !== undefined &&
    profile.matches !== null &&
    toCompare(profile).length > 0
  )
})

const KEY = "tact-compare-later"

/** Whoever said "not now" finds it in the settings. Only this phone knows that they said so. */
const laterAtom = Atom.keepAlive(
  Atom.writable(
    (): boolean => storage.read(KEY) !== null,
    (ctx, later: boolean) => ctx.setSelf(later),
  ),
)

/** The last comparison, until the app is closed. Photos that came later are new. */
const comparedAtom = Atom.keepAlive(Atom.make<Compared | null>(null))

/** Photos without a match. Only this phone knows them. Setting it to one of them keeps it. */
export const unmatchedAtom = Atom.writable(
  (get) => {
    const compared = get(comparedAtom)
    const profile = get(myProfileAtom)
    return compared === null || profile === undefined ? [] : unmatchedOf(compared, profile)
  },
  (ctx, kept: PhotoId) => {
    const compared = ctx.get(comparedAtom)
    if (compared !== null) ctx.set(comparedAtom, { ...compared, kept: [...compared.kept, kept] })
  },
)

const notNow = (set: <R, W>(atom: Atom.Writable<R, W>, value: W) => void) => {
  storage.write(KEY, "yes")
  set(laterAtom, true)
  set(comparedAtom, null)
}

/** What to offer under the photos: the first comparison, one for a new photo, or nothing. */
export const offerAtom = Atom.writable(
  (get): "first" | "new" | null => {
    const profile = get(myProfileAtom)
    if (!profile?.matches || !get(canCompareAtom)) return null
    const compared = get(comparedAtom)
    if (compared !== null) {
      return toCompare(profile).some(isNew(compared.candidates)) ? "new" : null
    }
    return profile.matches.photos.length === 0 && !get(laterAtom) ? "first" : null
  },
  (ctx, _: "later") => {
    notNow((atom, value) => ctx.set(atom, value))
  },
)

/** The pictures of one comparison. They are deleted with it, and nobody else's are in there. */
const folderAtom = Atom.make((get) => {
  const folder = openFolder()
  get.addFinalizer(folder.forget)
  return folder
}).pipe(Atom.setIdleTTL(0))

/** Pictures of the camera on their way into the folder. */
const looksAtom = Atom.make<ReadonlyArray<Promise<string | null>>>([]).pipe(Atom.setIdleTTL(0))

/** Lives as long as its screen, so the next comparison never begins with old photos. */
export const comparisonAtom = Atom.writable(
  (get): Comparison => {
    get.mount(folderAtom)
    get.mount(looksAtom)
    const agreed = get.once(myProfileAtom)?.matches?.agreed === true
    return { step: { at: agreed ? "loading" : "consent" }, candidates: [], known: [] }
  },
  (ctx, change: Partial<Comparison>) => ctx.setSelf({ ...ctx.get(comparisonAtom), ...change }),
).pipe(Atom.setIdleTTL(0))

const go = (get: Atom.FnContext, step: Step) => {
  // Nothing of a face stays.
  if (step.at === "result" || step.at === "trouble") get(folderAtom).forget()
  if (step.at === "result") {
    get.set(comparedAtom, { candidates: get(comparisonAtom).candidates, kept: [] })
  }
  get.set(comparisonAtom, { step })
}

const load = Effect.fnUntraced(function* (get: Atom.FnContext) {
  if (comparer === null) return
  const { findFaces } = comparer
  get.set(comparisonAtom, { step: { at: "loading" }, candidates: [], known: [] })
  get.set(looksAtom, [])
  get.refresh(folderAtom)
  const folder = get(folderAtom)
  // A photo that was just added may still be on its way into the profile.
  const profile = yield* get.result(profileAtom, { suspendOnWaiting: true })
  const look = (photo: ProfilePhoto) =>
    Effect.tryPromise(async () => {
      const uri = await folder.load(photo)
      return candidateOf(photo.id, profile.photos.indexOf(photo) + 1, uri, await findFaces(uri))
    })
  const all = { concurrency: "unbounded" } as const
  const matched = profile.photos.filter(({ id }) => profile.matches?.photos.includes(id))
  const [candidates, before] = yield* Effect.all(
    [Effect.forEach(toCompare(profile), look, all), Effect.forEach(matched, look, all)],
    all,
  )
  get.set(comparisonAtom, { candidates, known: before.filter(hasFace).map(({ uri }) => uri) })
  yield* goOn(get)
}, orTrouble)

/** Asks for a face, looks into the camera, or compares right away. */
const goOn = Effect.fnUntraced(function* (get: Atom.FnContext) {
  const comparison = get(comparisonAtom)
  const step = nextStep(comparison)
  go(get, step)
  if (step.at !== "comparing") return
  const client = yield* TactApi
  const { code } = yield* client("StartFaceCheck", undefined)
  const begun = yield* Clock.currentTimeMillis
  const photos = yield* compare(get, comparison.known)
  // The photos from before are too different this time, so only the camera helps.
  if (photos === null) return go(get, { at: "scan" })
  const since = (yield* Clock.currentTimeMillis) - begun
  if (photos.length > 0) yield* Effect.sleep(Duration.subtract(CODE_RESTS, Duration.millis(since)))
  yield* finish(get, code, photos)
})

/** The server takes no code sooner than this, because nobody does the moves so fast. */
const CODE_RESTS = Duration.seconds(2)

/** Which photos show the person in `looks`. Null when those don't show one person. */
const compare = (get: Atom.FnContext, looks: ReadonlyArray<string>) => {
  const candidates = get(comparisonAtom).candidates.filter(hasFace)
  return Effect.tryPromise(
    async () => comparer?.compare(looks, candidates, get(folderAtom).uri) ?? null,
  ).pipe(
    Effect.tapError((error) => Effect.sync(() => notice("Not compared", error))),
    Effect.orElseSucceed(() => null),
    Effect.map(
      (matches) => matches && candidates.filter((_, at) => matches[at]).map(({ id }) => id),
    ),
  )
}

/** The server doesn't hear that nothing matched. */
const finish = Effect.fnUntraced(function* (
  get: Atom.FnContext,
  code: string,
  photos: ReadonlyArray<PhotoId>,
) {
  get(folderAtom).forget()
  if (photos.length === 0) return go(get, { at: "result" })
  yield* save(get, code, photos)
})

const save = (get: Atom.FnContext, code: string, photos: ReadonlyArray<PhotoId>) =>
  Effect.gen(function* () {
    go(get, { at: "comparing" })
    const client = yield* TactApi
    const proof = yield* Effect.promise(() => proveApp(signedFor({ code, photos }), attest))
    // Once it is on its way, the app has to know the answer, also when they leave.
    yield* client("SavePhotoMatches", { matches: { code, photos, proof } }).pipe(
      Effect.tap((profile) => Effect.sync(() => takeProfile(get, profile))),
      Effect.uninterruptible,
    )
    go(get, { at: "result" })
  }).pipe(
    Effect.catch((error) =>
      Effect.sync(() =>
        go(
          get,
          error instanceof FaceCheckExpired
            ? { at: "trouble", trouble: "expired" }
            : { at: "notSaved", code, photos },
        ),
      ),
    ),
  )

const takeProfile = ({ registry }: Atom.FnContext, profile: MyProfile) =>
  takeAnswer(registry, profileAhead, profile)

/** Without internet, for example. Then they can try again. */
function orTrouble<A, E, R>(work: Effect.Effect<A, E, R>, get: Atom.FnContext) {
  return work.pipe(
    Effect.catch((error) =>
      Effect.sync(() => {
        notice("The photos were not loaded", error)
        go(get, { at: "trouble", trouble: "notLoaded" })
      }),
    ),
  )
}

/** Begins, and begins again after trouble. */
export const loadAtom = TactApi.runtime.fn<void>()((_, get) => load(get))

export const agreeAtom = TactApi.runtime.fn<Language>()((language, get) =>
  Effect.gen(function* () {
    const client = yield* TactApi
    const consent = { version: COMPARING_CONSENT.version, language }
    takeProfile(get, yield* client("AgreeToComparing", { consent }))
    yield* load(get)
  }),
)

/** Which face is theirs in the photo that was asked about. */
export const pickAtom = TactApi.runtime.fn<{ asked: Candidate; face: Box | "skipped" }>()(
  ({ asked, face }, get) => {
    get.set(comparisonAtom, {
      candidates: withFace(get(comparisonAtom).candidates, asked, face),
    })
    return orTrouble(goOn(get), get)
  },
)

/** A picture before each move, while they look straight ahead. */
export const lookAtom = Atom.fnSync<Photo>()((picture, get) => {
  const stored = get(folderAtom)
    .store(picture)
    .catch((error: unknown) => {
      notice("A picture of the face was not kept", error)
      return null
    })
  get.set(looksAtom, [...get(looksAtom), stored])
})

/** After all the moves, with the code of the look. */
export const lookedAtom = TactApi.runtime.fn<string>()((code, get) =>
  Effect.gen(function* () {
    go(get, { at: "comparing" })
    const looks = yield* Effect.promise(() => Promise.all(get(looksAtom)))
    get.set(looksAtom, [])
    const pictures = looks.filter((uri) => uri !== null)
    // One picture alone says too little.
    const photos = pictures.length === 1 ? null : yield* compare(get, pictures)
    if (photos === null) return go(get, { at: "trouble", trouble: "notSeen" })
    yield* finish(get, code, photos)
  }),
)

export const saveAgainAtom = TactApi.runtime.fn<{
  code: string
  photos: ReadonlyArray<PhotoId>
}>()(({ code, photos }, get) => save(get, code, photos))

/** Takes the consent back. The server deletes the matches. */
export const stopAtom = TactApi.runtime.fn<void>()((_, get) =>
  Effect.gen(function* () {
    const client = yield* TactApi
    takeProfile(get, yield* client("StopComparing", undefined))
    // Whoever just stopped it doesn't want to be asked again.
    notNow((atom, value) => get.set(atom, value))
  }),
)
