import {
  type ChatId,
  ChatPhotoRefused,
  chatClipUploadPath,
  chatPhotoUploadPath,
  MAX_CLIP_BYTES,
  MAX_PHOTO_BYTES,
  type MessageId,
} from "@tact/api"
import { Schema } from "effect"
import { blurOf, blurOfVideo, ifSoon } from "../ui/blurOf.ts"
import { type OnSent, sendFile } from "../video/sendVideo.ts"
import type { FileTrouble, LocalFile } from "./thread.ts"

const decodeRefused = Schema.decodeUnknownSync(Schema.fromJsonString(ChatPhotoRefused))

const send = async (
  chat: ChatId,
  id: MessageId,
  file: LocalFile & { readonly asksPerson: boolean },
  token: string,
  onSent: OnSent,
) => {
  const { asksPerson } = file
  if (file.kind === "photo") {
    const allowed = { type: "image/jpeg", most: MAX_PHOTO_BYTES, onSent }
    return sendFile(
      chatPhotoUploadPath(chat, id, { blur: await ifSoon(blurOf(file.uri)), asksPerson }),
      file.uri,
      token,
      allowed,
    )
  }
  const { kind, bars } = file
  const blur = kind === "circle" ? await ifSoon(blurOfVideo(file.uri)) : null
  return sendFile(chatClipUploadPath(chat, id, { kind, bars, blur, asksPerson }), file.uri, token, {
    type: kind === "voice" ? "audio/mp4" : "video/mp4",
    most: MAX_CLIP_BYTES[kind],
    onSent,
  })
}

/** Says why it was not sent, or null when it was. Throws when the server can't be reached. */
export const sendChatFile = async (
  ...file: Parameters<typeof send>
): Promise<FileTrouble | null> => {
  const { status, body } = await send(...file)
  if (status === 422) {
    const { reason, final } = decodeRefused(body)
    return final ? "final" : reason
  }
  if (status !== 204) throw new Error(`The server answered ${status}`)
  return null
}
