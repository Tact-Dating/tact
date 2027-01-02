import { Blur } from "@tact/api"
import { Schema } from "effect"
import { File } from "expo-file-system"
import { Image } from "expo-image"
import { ImageManipulator, SaveFormat } from "expo-image-manipulator"
import { createVideoPlayer, type VideoPlayer } from "expo-video"
import { Platform } from "react-native"
import { notice } from "../errors/notice.ts"

const isBlur = Schema.is(Blur)

/** Photos and videos never are. A phone that can't read the colors of a picture says so. */
const isSeeThrough = (blur: string) => atob(blur).charCodeAt(2) >= 0x80

/** iPhones do a part of the work only when they have nothing else to do. */
const PATIENCE = 30_000

const orNull = async (work: () => Promise<string>) => {
  // Browsers can't make them.
  if (Platform.OS === "web") return null
  const late = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("It took too long")), PATIENCE),
  )
  const blur = await Promise.race([work(), late]).catch((error: unknown) => {
    notice("A picture has no blur", error)
    return null
  })
  return isBlur(blur) && !isSeeThrough(blur) ? blur : null
}

/** Sending doesn't wait longer than this. The blur can still be added later. */
const SOON = 4000

/** Null when it isn't there soon. */
export const ifSoon = (blur: Promise<string | null>) =>
  Promise.race([blur, new Promise<null>((resolve) => setTimeout(() => resolve(null), SOON))])

/** The colors of a picture, very blurred, or null. It can be on the phone or on our server. */
export const blurOf = (uri: string) => orNull(() => Image.generateThumbhashAsync(uri))

/** Until then, a video has no pictures to give. */
const isReady = (player: VideoPlayer) =>
  new Promise<void>((resolve, reject) => {
    const check = () => {
      if (player.status === "readyToPlay") resolve()
      if (player.status === "error") reject(new Error("The video can't be played"))
    }
    player.addListener("statusChange", check)
    check()
  })

/** In seconds. Some videos have no picture at their very start, or a black one. */
const MOMENTS = [0.1, 0.5, 0]

const pictureOf = async (player: VideoPlayer) => {
  for (const moment of MOMENTS) {
    const [picture] = await player
      .generateThumbnailsAsync([moment], { maxWidth: 100, maxHeight: 100 })
      .catch(() => [])
    if (picture !== undefined) return picture
  }
  throw new Error("The video has no pictures")
}

const makeOfVideo = (uri: string) =>
  orNull(async () => {
    const player = createVideoPlayer(uri)
    try {
      await isReady(player)
      const picture = await ImageManipulator.manipulate(await pictureOf(player)).renderAsync()
      const { uri: file } = await picture.saveAsync({ format: SaveFormat.JPEG })
      return await Image.generateThumbhashAsync(file).finally(() => new File(file).delete())
    } finally {
      player.release()
    }
  })

const making = new Map<string, Promise<string | null>>()

/** The same for the start of a video. The screen and the upload can both ask for it. */
export const blurOfVideo = (uri: string) => {
  const running = making.get(uri)
  if (running !== undefined) return running
  const blur = makeOfVideo(uri)
  making.set(uri, blur)
  // One that failed can be tried again.
  void blur.then((made) => made === null && making.delete(uri))
  return blur
}
