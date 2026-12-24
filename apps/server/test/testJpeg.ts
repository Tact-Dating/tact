const segment = (marker: number, content: ReadonlyArray<number>) => {
  const length = content.length + 2
  return [0xff, marker, length >> 8, length & 0xff, ...content]
}
const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0))

/** What phones make of one of our test pictures. */
export const TEST_BLUR = "HMgVBQCId4+HeIdoiIiHd3eLgMf3"

export const SECRET_PLACE = "52.2297N 21.0122E"

/**
 * Has all parts of a JPEG that our server looks at, with a place in its notes the way
 * phones write it. Not a picture that anything could draw.
 */
export const testJpeg = (width = 1200, height = 1600, after: ReadonlyArray<number> = []) =>
  Uint8Array.from([
    ...[0xff, 0xd8],
    ...segment(0xe0, [...ascii("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    ...segment(0xe1, ascii(`Exif\0\0${SECRET_PLACE}`)),
    ...segment(0xe2, ascii("ICC_PROFILE\0colors")),
    ...segment(0xe2, ascii("MPF\0a second picture")),
    ...segment(0xfe, ascii(`Taken at ${SECRET_PLACE}`)),
    ...segment(0xc0, [8, height >> 8, height & 0xff, width >> 8, width & 0xff, 1, 1, 0x11, 0]),
    ...segment(0xda, [1, 1, 0, 0, 63, 0]),
    ...[1, 2, 0xff, 0, 3, 0xff, 0xd0, 4],
    ...[0xff, 0xd9],
    ...after,
  ])
