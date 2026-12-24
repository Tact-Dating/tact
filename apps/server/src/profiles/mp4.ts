import { VIDEO_SECONDS } from "@tact/api"

interface Box {
  readonly type: string
  /** Where its type is written. */
  readonly named: number
  readonly from: number
  readonly to: number
}

/** The parts of an MP4 between two places, or null when they don't add up. */
const boxesIn = (bytes: Uint8Array, from: number, to: number) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const boxes: Array<Box> = []
  let at = from
  while (at < to) {
    if (at + 8 > to) return null
    const short = view.getUint32(at)
    // 1 stands for a longer number after the type, 0 for "until the end".
    if (short === 1 && at + 16 > to) return null
    const size = short === 1 ? Number(view.getBigUint64(at + 8)) : short === 0 ? to - at : short
    const head = short === 1 ? 16 : 8
    if (size < head || at + size > to) return null
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8))
    boxes.push({ type, named: at + 4, from: at + head, to: at + size })
    at += size
  }
  return boxes
}

const GROUPS = ["moov", "trak", "mdia", "minf", "stbl", "edts", "dinf"]
/** Needed to play it. Everything else, like the place where it was filmed, goes. */
const NEEDED = [
  ...["ftyp", "mdat", "mvhd", "tkhd", "mdhd", "hdlr", "elst", "vmhd", "smhd", "dref"],
  ...["stsd", "stts", "ctts", "cslg", "stss", "stsc", "stsz", "stco", "co64", "sgpd", "sbgp"],
]
/** These begin with when the video was made. */
const DATED = ["mvhd", "tkhd", "mdhd"]

/**
 * Empties everything that isn't the video or its sound. The length stays the same,
 * because the file says where in it each picture is. Null when this is no MP4, or
 * not one that our app makes.
 */
export const cleanMp4 = (
  original: Uint8Array,
  allowed: {
    readonly min: number
    readonly max: number
    readonly onlySound?: boolean
  } = VIDEO_SECONDS,
) => {
  const bytes = original.slice()
  const view = new DataView(bytes.buffer)
  const tracks: Array<string> = []
  let seconds = 0

  const clean = (from: number, to: number): boolean => {
    const boxes = boxesIn(bytes, from, to)
    if (boxes === null) return false
    for (const { type, named, from, to } of boxes) {
      if (GROUPS.includes(type)) {
        if (!clean(from, to)) return false
        continue
      }
      if (!NEEDED.includes(type)) {
        bytes.set(Buffer.from("free"), named)
        bytes.fill(0, from, to)
        continue
      }
      if (DATED.includes(type)) {
        const long = bytes[from] === 1
        if (to - from < (long ? 32 : 20)) return false
        bytes.fill(0, from + 4, from + (long ? 20 : 12))
        if (type === "mvhd") {
          const scale = view.getUint32(from + (long ? 20 : 12))
          const length = long ? Number(view.getBigUint64(from + 24)) : view.getUint32(from + 16)
          seconds = length / scale
        }
      }
      if (type === "hdlr") {
        if (to - from < 24) return false
        tracks.push(String.fromCharCode(...bytes.subarray(from + 8, from + 12)))
        // The name of whatever made the track.
        bytes.fill(0, from + 24, to)
      }
    }
    return true
  }

  if (String.fromCharCode(...bytes.subarray(4, 8)) !== "ftyp") return null
  if (!clean(0, bytes.length)) return null
  // One picture and at most one sound. Phones can also write down places in a track.
  const fits = allowed.onlySound ? ["soun"] : ["vide", "soun,vide"]
  if (!fits.includes(tracks.sort().join())) return null
  // Phones cut between two pictures, so it is never exact.
  if (!(seconds >= allowed.min - 0.5 && seconds <= allowed.max + 0.5)) return null
  return { bytes, seconds: Math.round(seconds) }
}
