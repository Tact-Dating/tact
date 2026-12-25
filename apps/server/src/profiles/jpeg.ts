/** Phones send at most 1600. A small file can claim far more, and use up a phone's memory. */
export const LONGEST_SIDE = 4096

const SOI = 0xd8
const EOI = 0xd9
const SOS = 0xda

/** The size of the picture is in one of these. The three left out are something else. */
const isFrame = (marker: number) =>
  marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)

/** Without these, some pictures would have the wrong colors. */
const COLORS: ReadonlyArray<readonly [marker: number, name: string]> = [
  [0xe0, "JFIF\0"],
  [0xe2, "ICC_PROFILE\0"],
  [0xee, "Adobe"],
]

const isPicture = (marker: number, content: Uint8Array) => {
  const isNote = (marker >= 0xe0 && marker <= 0xef) || marker === 0xfe
  if (!isNote) return true
  return COLORS.some(
    ([known, name]) =>
      marker === known && [...name].every((char, at) => content[at] === char.charCodeAt(0)),
  )
}

/** Where the next marker after the picture's own data starts. */
const endOfScan = (bytes: Uint8Array, from: number) => {
  let at = bytes.indexOf(0xff, from)
  while (at !== -1) {
    const next = bytes[at + 1] ?? EOI
    // "FF 00" stands for a plain FF, and D0 to D7 only divide the data.
    if (next !== 0 && next !== 0xff && !(next >= 0xd0 && next <= 0xd7)) return at
    at = bytes.indexOf(0xff, at + 1)
  }
  return -1
}

/**
 * Takes out everything that isn't the picture. Phones write down where and when a
 * photo was taken, and some add a second picture or a video at the end. Null when
 * this is no complete JPEG.
 */
export const cleanJpeg = (bytes: Uint8Array) => {
  if (bytes[0] !== 0xff || bytes[1] !== SOI) return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const kept: Array<Uint8Array> = [bytes.subarray(0, 2)]
  let size: { width: number; height: number } | null = null
  let at = 2
  while (at + 4 <= bytes.length || bytes[at + 1] === EOI) {
    if (bytes[at] !== 0xff) return null
    const marker = bytes[at + 1] ?? 0
    if (marker === 0xff) {
      at += 1
      continue
    }
    if (marker === EOI) {
      if (size === null || size.width === 0 || size.height === 0) return null
      if (Math.max(size.width, size.height) > LONGEST_SIDE) return null
      kept.push(Uint8Array.of(0xff, EOI))
      return { ...size, bytes: joined(kept) }
    }
    const end = at + 2 + view.getUint16(at + 2)
    if (end < at + 4 || end > bytes.length) return null
    const content = bytes.subarray(at + 4, end)
    if (isFrame(marker)) {
      // With a second one, phones could take another size than we do.
      if (content.length < 5 || size !== null) return null
      size = { height: view.getUint16(at + 5), width: view.getUint16(at + 7) }
    }
    const next = marker === SOS ? endOfScan(bytes, end) : end
    if (next === -1) return null
    if (isPicture(marker, content)) kept.push(bytes.subarray(at, next))
    at = next
  }
  return null
}

const joined = (parts: ReadonlyArray<Uint8Array>) => {
  const all = new Uint8Array(parts.reduce((length, part) => length + part.length, 0))
  let at = 0
  for (const part of parts) {
    all.set(part, at)
    at += part.length
  }
  return all
}
