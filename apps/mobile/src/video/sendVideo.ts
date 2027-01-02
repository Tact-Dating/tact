import {
  MAX_VIDEO_BYTES,
  type PhotoId,
  type PhotoRefusal,
  PhotoRefused,
  type VideoTopic,
  videoUploadPath,
} from "@tact/api"
import { Schema } from "effect"
import { File, UploadType } from "expo-file-system"
import { Platform } from "react-native"
import { notice } from "../errors/notice.ts"
import { SERVER_URL } from "../server.ts"
import { blurOfVideo, ifSoon } from "../ui/blurOf.ts"

const decodeRefused = Schema.decodeUnknownSync(Schema.fromJsonString(PhotoRefused))

/** From 0 to 1. */
export type OnSent = (part: number) => void

/** Browsers tell how far they are only this way. */
const sendInBrowser = (url: string, body: Blob, headers: Record<string, string>, onSent: OnSent) =>
  new Promise<{ status: number; body: string }>((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open("PUT", url)
    for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value)
    request.upload.onprogress = ({ loaded, total }) => onSent(loaded / Math.max(1, total))
    request.onload = () => resolve({ status: request.status, body: request.responseText })
    request.onerror = () => reject(new Error("The server can't be reached"))
    request.send(body)
  })

/** The phone reads the file on its own while sending. For our code it would be a lot at once. */
export const sendFile = async (
  path: string,
  uri: string,
  token: string,
  { type, most, onSent }: { type: string; most: number; onSent: OnSent },
) => {
  const url = `${SERVER_URL}${path}`
  const headers = { authorization: `Bearer ${token}`, "content-type": type }
  if (Platform.OS === "web") {
    const body = await (await fetch(uri)).blob()
    return sendInBrowser(url, body, headers, onSent)
  }
  const file = new File(uri)
  if (file.size > most) throw new Error(`The file has ${file.size} bytes`)
  return file.upload(url, {
    httpMethod: "PUT",
    uploadType: UploadType.BINARY_CONTENT,
    headers,
    onProgress: ({ bytesSent, totalBytes }) => onSent(bytesSent / Math.max(1, totalBytes)),
  })
}

/** Says why it was not added, or null when it was. Throws when the server can't be reached. */
export const sendVideo = async (
  id: PhotoId,
  topic: VideoTopic,
  uri: string,
  token: string,
  onSent: OnSent,
): Promise<PhotoRefusal | null> => {
  const blur = await ifSoon(blurOfVideo(uri))
  const { status, body } = await sendFile(videoUploadPath(id, topic, blur), uri, token, {
    type: "video/mp4",
    most: MAX_VIDEO_BYTES,
    onSent,
  })
  if (status === 422) return decodeRefused(body).reason
  if (status !== 200) throw new Error(`The server answered ${status}`)
  return null
}

/** A film shows more than its owner wanted to keep, so it doesn't stay on the phone. */
export const forgetFile = (uri: string) => {
  if (Platform.OS === "web") return
  try {
    new File(uri).delete()
  } catch (error) {
    notice("A film was not deleted", error)
  }
}
