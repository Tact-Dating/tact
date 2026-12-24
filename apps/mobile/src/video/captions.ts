import { type Caption, MAX_CAPTION_LENGTH, MAX_CAPTIONS, VIDEO_SECONDS } from "@tact/api"

/** In seconds. How long a caption stays when nothing follows, so that slow readers get to its end. */
const STAYS = 1

/** What stands on the video at this moment. */
export const captionAt = (captions: ReadonlyArray<Caption>, seconds: number): string | null => {
  const last = captions.findLast(({ from }) => from <= seconds)
  return last !== undefined && seconds < last.to + STAYS ? last.text : null
}

/** What the server takes: nothing empty, and nothing outside of the longest video. */
export const cleanCaptions = (captions: ReadonlyArray<Caption>): ReadonlyArray<Caption> => {
  const inside = (seconds: number) => Math.min(VIDEO_SECONDS.max, Math.max(0, seconds))
  return captions
    .map(({ text, from, to }) => ({
      text: text.replace(/\s+/g, " ").trim().slice(0, MAX_CAPTION_LENGTH).trim(),
      from: inside(from),
      to: inside(to),
    }))
    .filter(({ text }) => text !== "")
    .slice(0, MAX_CAPTIONS)
}
