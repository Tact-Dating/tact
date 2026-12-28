import { Effect, Schema } from "effect"
import { Blur, blurQuery } from "./blur.ts"
import { hidesContact } from "./contact.ts"
import { knownOr } from "./known.ts"
import { AfterNo, PhotoId, PhotoState } from "./photo.ts"
import type { WordLists } from "./wordLists.ts"

/** In seconds. People film for longer than they keep, and cut off the rest. */
export const VIDEO_SECONDS = { min: 1, max: 30, filmed: 60 } as const

/** The phone makes videos smaller. 30 seconds of ours take about 10 MB. */
export const MAX_VIDEO_BYTES = 16_000_000

/** What someone talks about in their video. */
export const VideoTopic = Schema.Literals(["lookingFor", "aboutMe", "evening"])
export type VideoTopic = typeof VideoTopic.Type

/** Of one caption. Two lines on a small phone, three when someone writes more. */
export const MAX_CAPTION_LENGTH = 90

/** More than anyone says in 30 seconds. */
export const MAX_CAPTIONS = 40

const Seconds = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: VIDEO_SECONDS.max }))

/** What someone says in their video, and when. */
export const Caption = Schema.Struct({
  text: Schema.Trimmed.check(Schema.isNonEmpty(), Schema.isMaxLength(MAX_CAPTION_LENGTH)),
  from: Seconds,
  to: Seconds,
})
export type Caption = typeof Caption.Type

/** In seconds. How long a caption stays when nothing follows, so that slow readers get to its end. */
const CAPTION_STAYS = 1

/** What stands on the video at this moment. */
export const captionAt = (captions: ReadonlyArray<Caption>, seconds: number): Caption | null => {
  const last = captions.findLast(({ from }) => from <= seconds)
  return last !== undefined && seconds < last.to + CAPTION_STAYS ? last : null
}

/** From the first words to the last ones, also while nobody speaks in between. */
export const isBetweenCaptions = (captions: ReadonlyArray<Caption>, seconds: number) => {
  const [first, last] = [captions[0], captions.at(-1)]
  if (first === undefined || last === undefined) return false
  return first.from <= seconds && seconds < last.to + CAPTION_STAYS
}

/** Together, because a number can go on in the next caption. */
export const captionsHideContact = (
  captions: ReadonlyArray<{ readonly text: string }>,
  lists?: WordLists,
) => hidesContact(captions.map(({ text }) => text).join(" "), lists)

/** In the order they are said. Those from before a rule grew must still be readable. */
export const Captions = Schema.Array(Caption).check(Schema.isMaxLength(MAX_CAPTIONS))
export const NewCaptions = Captions.check(
  Schema.makeFilter(
    (captions: ReadonlyArray<Caption>) => !captionsHideContact(captions) || "Captions not allowed",
  ),
)

/** The one video on a profile. It is checked, removed and asked about like a photo. */
export const Video = Schema.Struct({
  id: PhotoId,
  state: knownOr(PhotoState, "checking"),
  /** Like the one of a photo. */
  path: Schema.String,
  /** Of its first picture. */
  blur: Schema.NullOr(Blur).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  /** Like the one of a photo. */
  afterNo: Schema.optionalKey(knownOr(AfterNo, "nothing")),
  topic: VideoTopic,
  seconds: Schema.Int,
  /** Empty when there are none. */
  captions: Captions,
})
export type Video = typeof Video.Type

/** A new video takes the place of the last one. Refusals are the same as for photos. */
export const videoUploadPath = (id: string, topic: VideoTopic, blur: string | null) =>
  [`/videos/${id}?topic=${topic}`, ...blurQuery(blur)].join("&")
