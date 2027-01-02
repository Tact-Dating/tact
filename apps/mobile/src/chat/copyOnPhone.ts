import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from "expo-crypto"
import { File, Paths } from "expo-file-system"
import { Platform } from "react-native"
import { notice } from "../errors/notice.ts"
import { storage } from "../storage.ts"

const KEY = "tact-chats-key"

interface Place {
  /** Newest first. One that was cut off can't be decrypted, and then the other one counts. */
  readonly read: () => Promise<ReadonlyArray<Uint8Array>>
  readonly write: (bytes: Uint8Array) => Promise<void>
  readonly remove: () => void
}

/** Neither iPhones nor Android put this folder in a backup. */
const cache = (): Place => {
  const file = () => new File(Paths.cache, "chats")
  const next = () => new File(Paths.cache, "chats-next")
  return {
    read: () =>
      Promise.all([next(), file()].filter(({ exists }) => exists).map((each) => each.bytes())),
    write: async (bytes) => {
      const written = next()
      await written.write(bytes)
      await written.move(file(), { overwrite: true })
    },
    remove: () => {
      for (const each of [next(), file()]) if (each.exists) each.delete()
    },
  }
}

/** Browsers are only for development. */
const browser = (): Place => ({
  read: async () => {
    const text = localStorage.getItem("tact-chats")
    return text === null ? [] : [Uint8Array.from(atob(text), (char) => char.charCodeAt(0))]
  },
  write: async (bytes) => {
    const text = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("")
    localStorage.setItem("tact-chats", btoa(text))
  },
  remove: () => localStorage.removeItem("tact-chats"),
})

const place = Platform.OS === "web" ? browser() : cache()

/** Without the key, which never leaves this phone, the file says nothing to anyone. */
const knownKey = async () => {
  const known = storage.read(KEY)
  return known === null ? null : AESEncryptionKey.import(known, "base64")
}

const newKey = async () => {
  const key = await AESEncryptionKey.generate()
  storage.write(KEY, await key.encoded("base64"), { onlyHere: true })
  return key
}

/** One after the other, so that nothing is written after it was deleted. */
let last: Promise<unknown> = Promise.resolve()
const inTurn = <A>(what: string, action: () => Promise<A>): Promise<A | null> => {
  const done = last.then(action).catch((error) => {
    notice(`The copy of the chats, could not ${what}`, error)
    return null
  })
  last = done
  return done
}

export const readChats = () =>
  inTurn("read", async () => {
    const key = await knownKey()
    if (key === null) return null
    for (const bytes of await place.read()) {
      const text = await aesDecryptAsync(AESSealedData.fromCombined(bytes), key).then(
        (plain) => new TextDecoder().decode(plain),
        () => null,
      )
      if (text !== null) return text
    }
    return null
  })

/** In milliseconds. Several things often change at once, like when a chat opens. */
const WRITE_AFTER = 300

let waiting: { readonly text: string; readonly timer: ReturnType<typeof setTimeout> } | null = null

export const writeChatsSoon = (text: string) => {
  clearTimeout(waiting?.timer)
  waiting = { text, timer: setTimeout(writeChatsNow, WRITE_AFTER) }
}

/** Writes what still waits, if there is anything. */
export const writeChatsNow = () => {
  if (waiting === null) return
  const { text, timer } = waiting
  clearTimeout(timer)
  waiting = null
  void inTurn("write", async () => {
    const key = (await knownKey()) ?? (await newKey())
    const sealed = await aesEncryptAsync(new TextEncoder().encode(text), key)
    await place.write(await sealed.combined())
  })
}

export const deleteChats = () => {
  clearTimeout(waiting?.timer)
  waiting = null
  return inTurn("delete", async () => {
    storage.remove(KEY)
    place.remove()
  })
}
