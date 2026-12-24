import { Schema } from "effect"
import { PhotoId, PhotoState } from "./photo.ts"

/** In seconds. People film for longer than they keep, and cut off the rest. */
export const VIDEO_SECONDS = { min: 3, max: 30, filmed: 60 } as const

/** The phone makes videos smaller. 30 seconds of ours take about 10 MB. */
export const MAX_VIDEO_BYTES = 16_000_000

/** What someone talks about in their video. */
export const VideoTopic = Schema.Literals(["lookingFor", "aboutMe", "evening"])
export type VideoTopic = typeof VideoTopic.Type

/** The one video on a profile. It is checked, removed and asked about like a photo. */
export const Video = Schema.Struct({
  id: PhotoId,
  state: PhotoState,
  /** Like the one of a photo. */
  path: Schema.String,
  topic: VideoTopic,
  seconds: Schema.Int,
})
export type Video = typeof Video.Type

/** A new video takes the place of the last one. Refusals are the same as for photos. */
export const videoUploadPath = (id: string, topic: VideoTopic) => `/videos/${id}?topic=${topic}`
