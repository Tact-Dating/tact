import type { Photo as ProfilePhoto } from "@tact/api"
import * as Crypto from "expo-crypto"
import { Directory, File, Paths } from "expo-file-system"
import { Platform } from "react-native"
import type { Photo } from "react-native-vision-camera"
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

export const loadPhoto = async ({ id, path }: ProfilePhoto) => {
  const from = `${SERVER_URL}${path}`
  if (Platform.OS === "web") return from
  return (await File.downloadFileAsync(from, new File(folder(), `${id}.jpg`))).uri
}

/**
 * Stores a picture of the camera, which was only in memory until now. That way none can be left
 * behind anywhere else. Without the folder, because someone left in the meantime, this fails.
 */
export const storePicture = async (picture: Photo) => {
  try {
    const file = new File(folder(), `${Crypto.randomUUID()}.jpg`)
    await picture.saveToFileAsync(decodeURIComponent(file.uri.replace(/^file:\/\//, "")))
    return file.uri
  } finally {
    picture.dispose()
  }
}
