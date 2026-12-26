import {
  MAX_PHOTO_BYTES,
  PHOTO_SIZE,
  Photo,
  type PhotoId,
  type PhotoRefusal,
  PhotoRefused,
  photoUploadPath,
} from "@tact/api"
import { Schema } from "effect"
import { File } from "expo-file-system"
import { ImageManipulator, SaveFormat } from "expo-image-manipulator"
import { type ImagePickerAsset, launchImageLibraryAsync } from "expo-image-picker"
import { Platform } from "react-native"
import { blurOf, ifSoon } from "../ui/blurOf.ts"
import { forgetFile, type OnSent, sendFile } from "../video/sendVideo.ts"

/** The phone's own window for photos. The app sees only the ones that are picked there. */
export const pickPhotos = async (most: number) => {
  const { assets } = await launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsMultipleSelection: most > 1,
    selectionLimit: most,
    orderedSelection: true,
  })
  return (assets ?? []).slice(0, most)
}

/** Small enough to load fast, and always a JPEG, whatever the camera makes. */
export const shrink = async ({ uri, width, height }: ImagePickerAsset) => {
  const context = ImageManipulator.manipulate(uri)
  if (Math.max(width, height) > PHOTO_SIZE) {
    context.resize(width > height ? { width: PHOTO_SIZE } : { height: PHOTO_SIZE })
  }
  const image = await context.renderAsync()
  for (const compress of [0.8, 0.6, 0.4]) {
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress })
    if ((await sizeOf(saved.uri)) <= MAX_PHOTO_BYTES) return saved.uri
    forgetFile(saved.uri)
  }
  return null
}

const sizeOf = async (uri: string) =>
  Platform.OS === "web" ? (await (await fetch(uri)).blob()).size : new File(uri).size

const decodePhoto = Schema.decodeUnknownSync(Schema.fromJsonString(Photo))
const decodeRefused = Schema.decodeUnknownSync(Schema.fromJsonString(PhotoRefused))

/** Says why it was not added, or null when it was. Throws when the server can't be reached. */
export const uploadPhoto = async (
  id: PhotoId,
  jpeg: string,
  token: string,
  onSent: OnSent,
): Promise<PhotoRefusal | null> => {
  const { status, body } = await sendFile(
    photoUploadPath(id, await ifSoon(blurOf(jpeg))),
    jpeg,
    token,
    {
      type: "image/jpeg",
      most: MAX_PHOTO_BYTES,
      onSent,
    },
  )
  if (status === 422) return decodeRefused(body).reason
  if (status !== 200) throw new Error(`The server answered ${status}`)
  decodePhoto(body)
  return null
}
