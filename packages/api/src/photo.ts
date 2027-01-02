import { Effect, Schema } from "effect"
import { Blur, blurQuery } from "./blur.ts"
import { knownOr } from "./known.ts"

/** Made by the phone, so a photo sent twice after a lost connection is stored once. */
export const PhotoId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("PhotoId"))
export type PhotoId = typeof PhotoId.Type

export const MAX_PHOTOS = 3

/** The phone makes photos smaller before it sends them, so nobody gets near this. */
export const MAX_PHOTO_BYTES = 1_500_000

/** The longer side after that, in pixels. */
export const PHOTO_SIZE = 1600

/** Trying out photos is fine. Filling our storage is not. */
export const PHOTOS_A_DAY = 40

export const PhotoState = Schema.Literals([
  /** Nobody else sees it yet. */
  "checking",
  "shown",
  /** Revealing, so others see it blurred until they tap. */
  "blurred",
  /** It shows sex or nudity. Only its owner sees it. */
  "refused",
  /** Refused, and the owner asked for a person to look, the first or the second time. */
  "asked",
])
export type PhotoState = typeof PhotoState.Type

/**
 * What the owner can still do about a refused photo or video after a person has said no:
 * tell why that is wrong, once, or nothing any more.
 */
export const AfterNo = Schema.Literals(["appeal", "nothing"])
export type AfterNo = typeof AfterNo.Type

export const Photo = Schema.Struct({
  id: PhotoId,
  state: knownOr(PhotoState, "checking"),
  /** Where to load it from, on our server. It works for a day or two, for anyone who has it. */
  path: Schema.String,
  blur: Schema.NullOr(Blur).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  /** Only for its owner, and only when a person refused it. */
  afterNo: Schema.optionalKey(knownOr(AfterNo, "nothing")),
})
export type Photo = typeof Photo.Type

/** Adding a photo is no RPC, because those would turn it into a long text first. */
export const photoUploadPath = (id: string, blur: string | null) =>
  [`/photos/${id}`, ...blurQuery(blur)].join("?")

export const PhotoRefusal = Schema.Literals([
  /** Not a JPEG, or too large. */
  "unreadable",
  "tooSmall",
  /** There are already MAX_PHOTOS. */
  "noRoom",
  "tooManyToday",
])
export type PhotoRefusal = typeof PhotoRefusal.Type
/** The answer to an upload, when it isn't the photo. */
export const PhotoRefused = Schema.Struct({ reason: PhotoRefusal })
