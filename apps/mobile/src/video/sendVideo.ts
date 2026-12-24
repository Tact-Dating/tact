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
export const sendFile = async (
  path: string,
  uri: string,
  token: string,
  { type, most }: { type: string; most: number },
) => {
  const url = `${SERVER_URL}${path}`
  const headers = { authorization: `Bearer ${token}`, "content-type": type }
  if (Platform.OS === "web") {
    const body = await (await fetch(uri)).blob()
    const answer = await fetch(url, { method: "PUT", headers, body })
    return { status: answer.status, body: await answer.text() }
  }
  const file = new File(uri)
  if (file.size > most) throw new Error(`The file has ${file.size} bytes`)
  return file.upload(url, { httpMethod: "PUT", uploadType: UploadType.BINARY_CONTENT, headers })
}

/** Says why it was not added, or null when it was. Throws when the server can't be reached. */
export const sendVideo = async (
  id: PhotoId,
  topic: VideoTopic,
  uri: string,
  token: string,
): Promise<PhotoRefusal | null> => {
  const { status, body } = await sendFile(videoUploadPath(id, topic), uri, token, {
    type: "video/mp4",
    most: MAX_VIDEO_BYTES,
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
    console.warn("A film was not deleted", error)
  }
}
