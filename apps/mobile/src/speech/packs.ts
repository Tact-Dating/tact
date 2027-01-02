import { SPEECH_FINDER, SPEECH_VERSION, SPEECH_VOICES, speechPath } from "@tact/api"
import { Directory, File, Paths } from "expo-file-system"
import { notice } from "../errors/notice.ts"
import { SERVER_URL } from "../server.ts"
import { oncePer } from "./oncePer.ts"

/** Neither iPhones nor Android put this folder in a backup. They may empty it, then we load again. */
const everything = () => new Directory(Paths.cache, "speech")
const folder = () => new Directory(everything(), SPEECH_VERSION)

type Unpack = (from: string, to: string) => Promise<void>

/** An app with a newer version needs other files, and these are big. */
const forgetOlder = () => {
  if (!everything().exists) return
  for (const each of everything().list()) {
    if (each.name === SPEECH_VERSION) continue
    try {
      each.delete()
    } catch (error) {
      notice("An older speech file was not deleted", error)
    }
  }
}

const load = async (name: string, token: string, unpack: Unpack) => {
  const ready = new File(folder(), name.replace(/\.gz$/, ""))
  if (ready.exists) return ready.uri
  forgetOlder()
  folder().create({ intermediates: true, idempotent: true })
  const packed = new File(folder(), name)
  try {
    await File.downloadFileAsync(`${SERVER_URL}${speechPath(name)}`, packed, {
      headers: { authorization: `Bearer ${token}` },
      idempotent: true,
    })
    await unpack(packed.uri, ready.uri)
  } finally {
    if (packed.exists) packed.delete()
  }
  return ready.uri
}

/**
 * Where a file for writing down speech is on the phone. Loads it from our server when it isn't
 * there yet, and goes on with that after the chat is closed, so that the next message has it.
 */
export const speechFile = oncePer(load)

/** After one of them could not be read. */
export const forgetSpeechFiles = () => {
  try {
    if (folder().exists) folder().delete()
  } catch (error) {
    notice("The speech files were not deleted", error)
  }
}

export const loadFinder = async (token: string, unpack: Unpack) => ({
  finder: await speechFile(SPEECH_FINDER, token, unpack),
  voices: await speechFile(SPEECH_VOICES, token, unpack),
})
