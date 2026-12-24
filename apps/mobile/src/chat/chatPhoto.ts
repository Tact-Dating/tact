import { PHOTO_SIZE } from "@tact/api"
import { ImageManipulator, SaveFormat } from "expo-image-manipulator"
import { forgetFile } from "../video/sendVideo.ts"
import type { LocalPhoto } from "./thread.ts"

/** Turns what the camera made into a small JPEG, and deletes the original. */
export const prepare = async (original: string): Promise<LocalPhoto> => {
  // Cameras note how to turn a photo. Its real sides are known only after that.
  const upright = await ImageManipulator.manipulate(original).renderAsync()
  const { width, height } = upright
  const context = ImageManipulator.manipulate(upright)
  if (Math.max(width, height) > PHOTO_SIZE) {
    context.resize(width > height ? { width: PHOTO_SIZE } : { height: PHOTO_SIZE })
  }
  const small = await context.renderAsync()
  const saved = await small.saveAsync({ format: SaveFormat.JPEG, compress: 0.7 })
  forgetFile(original)
  return { kind: "photo", uri: saved.uri, width: saved.width, height: saved.height }
}
