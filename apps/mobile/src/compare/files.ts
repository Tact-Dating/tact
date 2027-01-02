import type { Photo as ProfilePhoto } from "@tact/api"
import * as Crypto from "expo-crypto"
import { Directory, File, Paths } from "expo-file-system"
import { Platform } from "react-native"
import type { Photo } from "react-native-vision-camera"
import { notice } from "../errors/notice.ts"
import { SERVER_URL } from "../server.ts"

/** Everything of all comparisons lies in here. The phone keeps no backup of its caches. */
const everything = () => new Directory(Paths.cache, "same-face")

const remove = (folder: Directory) => {
  try {
    if (folder.exists) folder.delete()
  } catch (error) {
    notice("The pictures of a comparison were not deleted", error)
  }
}

/** When the app starts, in case it was closed in the middle of a comparison. */
export const forgetPictures = () => {
  if (Platform.OS !== "web") remove(everything())
}

/** What one comparison needs. */
export interface Folder {
  readonly uri: string
  readonly load: (photo: ProfilePhoto) => Promise<string>
  readonly store: (picture: Photo) => Promise<string>
  readonly forget: () => void
}

const addressOf = ({ path }: ProfilePhoto) => `${SERVER_URL}${path}`

const onWeb: Folder = {
  uri: "",
  load: async (photo) => addressOf(photo),
  store: async () => "",
  forget: () => {},
}

/** Each comparison has its own, so that one that ends never takes away the pictures of the next. */
export const openFolder = (): Folder => {
  if (Platform.OS === "web") return onWeb
  const folder = new Directory(everything(), Crypto.randomUUID())
  folder.create({ intermediates: true })
  return {
    uri: folder.uri,
    load: async (photo) =>
      (await File.downloadFileAsync(addressOf(photo), new File(folder, `${photo.id}.jpg`))).uri,
    // It was only in memory until now, so none can be left behind anywhere else. Without the
    // folder, because someone left in the meantime, this fails.
    store: async (picture) => {
      try {
        const file = new File(folder, `${Crypto.randomUUID()}.jpg`)
        await picture.saveToFileAsync(decodeURIComponent(file.uri.replace(/^file:\/\//, "")))
        return file.uri
      } finally {
        picture.dispose()
      }
    },
    forget: () => remove(folder),
  }
}
