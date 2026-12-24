import { Blur } from "@tact/api"
import { Schema } from "effect"
import { Image } from "expo-image"
import { ImageManipulator, SaveFormat } from "expo-image-manipulator"
import { createVideoPlayer, type VideoPlayer } from "expo-video"
import { Platform } from "react-native"

const isBlur = Schema.is(Blur)

/** Nobody should wait for this. The picture is fine without it. */
const PATIENCE = 4000

const orNull = async (work: () => Promise<string>) => {
  // Browsers can't make them.
  if (Platform.OS === "web") return null
  const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), PATIENCE))
  const blur = await Promise.race([work(), late]).catch((error: unknown) => {
    console.warn("A picture has no blur", error)
    return null
  })
  return isBlur(blur) ? blur : null
}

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

/** The same for the first picture of a video. */
export const blurOfVideo = (uri: string) =>
  orNull(async () => {
    const player = createVideoPlayer(uri)
    try {
      await isReady(player)
      const [first] = await player.generateThumbnailsAsync([0], { maxWidth: 100, maxHeight: 100 })
      if (first === undefined) throw new Error("The video has no pictures")
      const picture = await ImageManipulator.manipulate(first).renderAsync()
      const { uri: file } = await picture.saveAsync({ format: SaveFormat.JPEG })
      return await Image.generateThumbhashAsync(file)
    } finally {
      player.release()
    }
  })
