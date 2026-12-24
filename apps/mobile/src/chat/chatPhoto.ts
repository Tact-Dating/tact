import {
  type ChatId,
  type ChatPhotoRefusal,
  ChatPhotoRefused,
  chatPhotoPath,
  MAX_PHOTO_BYTES,
  type MessageId,
  PHOTO_SIZE,
} from "@tact/api"
import { Schema } from "effect"
import { File } from "expo-file-system"
import { ImageManipulator, SaveFormat } from "expo-image-manipulator"
import { Platform } from "react-native"
import { SERVER_URL } from "../server.ts"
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
  return { uri: saved.uri, width: saved.width, height: saved.height }
}

const decodeRefused = Schema.decodeUnknownSync(ChatPhotoRefused)

/** Says why it was not sent, or null when it was. Throws when the server can't be reached. */
export const uploadChatPhoto = async (
  chat: ChatId,
  id: MessageId,
  { uri }: LocalPhoto,
  token: string,
): Promise<ChatPhotoRefusal | null> => {
  const jpeg = await readFile(uri)
  if (jpeg.length > MAX_PHOTO_BYTES) return "unreadable"
  const response = await fetch(`${SERVER_URL}${chatPhotoPath(chat, id)}`, {
    method: "PUT",
    headers: { authorization: `Bearer ${token}`, "content-type": "image/jpeg" },
    body: jpeg.buffer,
  })
  if (response.status === 422) return decodeRefused(await response.json()).reason
  if (!response.ok) throw new Error(`The server answered ${response.status}`)
  return null
}

const readFile = async (uri: string) => {
  if (Platform.OS !== "web") return new File(uri).bytes()
  return new Uint8Array(await (await fetch(uri)).arrayBuffer())
}
