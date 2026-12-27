import type { Photo } from "@tact/api"
import { Directory, File, Paths } from "expo-file-system"
import { Platform } from "react-native"
import { SERVER_URL } from "../server.ts"

/**
 * Everything that a comparison needs lies in one folder, so that all of it goes at once. The phone
 * keeps no backup of its caches.
 */
const folder = () => new Directory(Paths.cache, "same-face")

/** After each comparison, and when the app starts, in case it was closed in the middle of one. */
export const forgetPictures = () => {
  if (Platform.OS === "web") return
  try {
    const old = folder()
    if (old.exists) old.delete()
  } catch (error) {
    console.warn("The pictures of a comparison were not deleted", error)
  }
}

export const makeFolder = () => {
  if (Platform.OS === "web") return ""
  forgetPictures()
  const made = folder()
  made.create()
  return made.uri
}

export const loadPhoto = async ({ id, path }: Photo) => {
  const from = `${SERVER_URL}${path}`
  if (Platform.OS === "web") return from
  return (await File.downloadFileAsync(from, new File(folder(), `${id}.jpg`))).uri
}

/** Takes over a picture that the camera stored somewhere else. */
export const takeOver = (path: string) => {
  const picture = new File(path.startsWith("file:") ? path : `file://${path}`)
  try {
    picture.moveSync(folder())
    return picture.uri
  } catch (error) {
    // Someone who left in the meantime has no folder any more.
    picture.delete()
    throw error
  }
}
