import {
  type ChatId,
  type ChatPhotoRefusal,
  ChatPhotoRefused,
  chatClipUploadPath,
  chatPhotoPath,
  MAX_CLIP_BYTES,
  MAX_PHOTO_BYTES,
  type MessageId,
} from "@tact/api"
import { Schema } from "effect"
import { sendFile } from "../video/sendVideo.ts"
import type { LocalFile } from "./thread.ts"

const decodeRefused = Schema.decodeUnknownSync(Schema.fromJsonString(ChatPhotoRefused))

const send = (chat: ChatId, id: MessageId, file: LocalFile, token: string) => {
  if (file.kind === "photo") {
    const allowed = { type: "image/jpeg", most: MAX_PHOTO_BYTES }
    return sendFile(chatPhotoPath(chat, id), file.uri, token, allowed)
  }
  const { kind, bars } = file
  return sendFile(chatClipUploadPath(chat, id, kind, bars), file.uri, token, {
    type: kind === "voice" ? "audio/mp4" : "video/mp4",
    most: MAX_CLIP_BYTES[kind],
  })
}

/** Says why it was not sent, or null when it was. Throws when the server can't be reached. */
export const sendChatFile = async (
  ...file: Parameters<typeof send>
): Promise<ChatPhotoRefusal | null> => {
  const { status, body } = await send(...file)
  if (status === 422) return decodeRefused(body).reason
  if (status !== 204) throw new Error(`The server answered ${status}`)
  return null
}
