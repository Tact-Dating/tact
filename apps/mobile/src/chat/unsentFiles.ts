import { File, Paths } from "expo-file-system"
import { Platform } from "react-native"
import { notice } from "../errors/notice.ts"
import { forgetFile } from "../video/sendVideo.ts"
import { makeInUse } from "./inUse.ts"
import type { LocalFile } from "./thread.ts"

const UNSENT = "unsent-"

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
    moved.moveSync(new File(Paths.cache, `${UNSENT}${moved.name}`), { overwrite: true })
    return { ...file, uri: moved.uri }
  } catch (error) {
    // It can still be sent from where it is, only not after the app was closed.
    notice("A file was not moved", error)
    return file
  }
}

const files = makeInUse((uri) => {
  if (Platform.OS !== "web" && new File(uri).exists) forgetFile(uri)
})

/** Keeps a file on the phone until the function that it gives back is called. */
export const holdFile = files.use

export const forgetFiles = (uris: Iterable<string>) => {
  for (const uri of uris) files.forget(uri)
}

/** Files that nobody knows any more, because the app was closed while it still read them. */
export const forgetLeftovers = (left: ReadonlySet<string>) => {
  if (Platform.OS === "web") return
  const names = new Set([...left].map((uri) => uri.split("/").at(-1)))
  try {
    forgetFiles(
      Paths.cache
        .list()
        .filter(({ name }) => name.startsWith(UNSENT) && !names.has(name))
        .map(({ uri }) => uri),
    )
  } catch (error) {
    notice("Old recordings were not deleted", error)
  }
}
