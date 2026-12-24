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
import { ImageManipulator, SaveFormat } from "expo-image-manipulator"
import { type ImagePickerAsset, launchImageLibraryAsync } from "expo-image-picker"
import { SERVER_URL } from "../server.ts"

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

const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))

/** Small enough to load fast, and always a JPEG, whatever the camera makes. */
export const shrink = async ({ uri, width, height }: ImagePickerAsset) => {
  const context = ImageManipulator.manipulate(uri)
  if (Math.max(width, height) > PHOTO_SIZE) {
    context.resize(width > height ? { width: PHOTO_SIZE } : { height: PHOTO_SIZE })
  }
  const image = await context.renderAsync()
  for (const compress of [0.8, 0.6, 0.4]) {
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress, base64: true })
    const bytes = bytesOf(saved.base64 ?? "")
    if (bytes.length <= MAX_PHOTO_BYTES) return bytes
  }
  return null
}

const decodePhoto = Schema.decodeUnknownSync(Photo)
const decodeRefused = Schema.decodeUnknownSync(PhotoRefused)

/** Says why it was not added, or null when it was. Throws when the server can't be reached. */
export const uploadPhoto = async (
  id: PhotoId,
  jpeg: Uint8Array<ArrayBuffer>,
  token: string,
): Promise<PhotoRefusal | null> => {
  const response = await fetch(`${SERVER_URL}${photoUploadPath(id)}`, {
    method: "PUT",
    headers: { authorization: `Bearer ${token}`, "content-type": "image/jpeg" },
    body: jpeg.buffer,
  })
  if (response.status === 422) return decodeRefused(await response.json()).reason
  if (!response.ok) throw new Error(`The server answered ${response.status}`)
  decodePhoto(await response.json())
  return null
}
