import { readFileSync } from "node:fs"

/** Eight seconds, with a title and a place written into it. */
export const testVideo = () =>
  new Uint8Array(readFileSync(new URL("../src/dev/test-photos/hello.mp4", import.meta.url)))

/** As large as phones send them, so that it is stored in several parts. */
export const longVideo = () => {
  const more = Buffer.alloc(9_500_000, 7)
  more.writeUInt32BE(more.length)
  more.write("mdat", 4)
  return new Uint8Array(Buffer.concat([testVideo(), more]))
}

/** Seven seconds of a tone, with a place written into it. */
export const testVoice = () =>
  new Uint8Array(readFileSync(new URL("../src/dev/test-photos/voice.m4a", import.meta.url)))
