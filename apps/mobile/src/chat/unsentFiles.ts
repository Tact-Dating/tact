import { File, Paths } from "expo-file-system"
import { Platform } from "react-native"
import { forgetFile } from "../video/sendVideo.ts"
import type { LocalFile } from "./thread.ts"

/** Phones keep this folder while the app is closed, but in no backup. */
const folder = () => Paths.cache.uri.replace(/\/?$/, "/")

/** An update of the app moves the folder, so only what comes after it stays the same. */
export const pathOf = (uri: string) =>
  Platform.OS !== "web" && uri.startsWith(folder()) ? uri.slice(folder().length) : null

export const uriOf = (path: string) => `${folder()}${path}`

/** iPhones empty the folder that some recordings are in, so those move. */
export const keepFile = <F extends LocalFile>(file: F): F => {
  if (Platform.OS === "web" || pathOf(file.uri) !== null) return file
  try {
    const moved = new File(file.uri)
    moved.moveSync(new File(Paths.cache, `unsent-${moved.name}`), { overwrite: true })
    return { ...file, uri: moved.uri }
  } catch (error) {
    // It can still be sent from where it is, only not after the app was closed.
    console.warn("A file was not moved", error)
    return file
  }
}

export const forgetFiles = (uris: Iterable<string>) => {
  if (Platform.OS === "web") return
  for (const uri of uris) if (new File(uri).exists) forgetFile(uri)
}
