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
import { SERVER_URL } from "../server.ts"

const decodeRefused = Schema.decodeUnknownSync(Schema.fromJsonString(PhotoRefused))

/** The phone reads the file on its own while sending. For our code it would be a lot at once. */
const send = async (url: string, uri: string, token: string) => {
  const headers = { authorization: `Bearer ${token}`, "content-type": "video/mp4" }
  if (Platform.OS === "web") {
    const body = await (await fetch(uri)).blob()
    const answer = await fetch(url, { method: "PUT", headers, body })
    return { status: answer.status, body: await answer.text() }
  }
  const file = new File(uri)
  if (file.size > MAX_VIDEO_BYTES) throw new Error(`The video has ${file.size} bytes`)
  return file.upload(url, { httpMethod: "PUT", uploadType: UploadType.BINARY_CONTENT, headers })
}

/** Says why it was not added, or null when it was. Throws when the server can't be reached. */
export const sendVideo = async (
  id: PhotoId,
  topic: VideoTopic,
  uri: string,
  token: string,
): Promise<PhotoRefusal | null> => {
  const { status, body } = await send(`${SERVER_URL}${videoUploadPath(id, topic)}`, uri, token)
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
    console.warn("A film was not deleted", error)
  }
}
