import { Effect, Redacted, Schema } from "effect"

export class BadCopyKeys extends Schema.TaggedError<BadCopyKeys>()("BadCopyKeys", {
  message: Schema.String,
}) {}

/** The number is stored with everything a key has encrypted, so that keys can be changed. */
export interface CopyKey {
  readonly number: number
  readonly key: CryptoKey
}

const AES = "AES-GCM"
const NONCE_BYTES = 12

const bytesOf = (text: string) => {
  try {
    return Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0))
  } catch {
    return new Uint8Array()
  }
}

/**
 * Reads "2:key, 1:key". The first one encrypts, and all of them open what they have encrypted.
 * A mistake stops the deploy, and the message never repeats a key.
 */
export const readCopyKeys = Effect.fnUntraced(function* (text: Redacted.Redacted<string>) {
  const entries = Redacted.value(text)
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "")
  const all: Array<CopyKey> = []
  for (const [at, entry] of entries.entries()) {
    const [, digits = "", secret = ""] = /^(\d{1,3}):(\S+)$/.exec(entry) ?? []
    const number = Number(digits)
    const bytes = bytesOf(secret)
    const isTaken = all.some((other) => other.number === number)
    if (number < 1 || number > 255 || isTaken || bytes.length !== 32) {
      return yield* new BadCopyKeys({
        message: `Entry ${at + 1} of TACT_CHAT_COPY_KEYS must be a number of its own from 1 to 255, a colon and 32 bytes in Base64`,
      })
    }
    const key = yield* Effect.promise(() =>
      crypto.subtle.importKey("raw", bytes, AES, false, ["encrypt", "decrypt"]),
    )
    all.push({ number, key })
  }
  return all
})

const named = (name: string) => new TextEncoder().encode(name)

/** The number of the key, then the nonce, then the rest. It only opens under the same name. */
export const seal = ({ number, key }: CopyKey, name: string, bytes: Uint8Array<ArrayBuffer>) =>
  Effect.promise(async () => {
    const iv = crypto.getRandomValues(new Uint8Array(NONCE_BYTES))
    const additionalData = named(name)
    const hidden = await crypto.subtle.encrypt({ name: AES, iv, additionalData }, key, bytes)
    const sealed = new Uint8Array(1 + NONCE_BYTES + hidden.byteLength)
    sealed[0] = number
    sealed.set(iv, 1)
    sealed.set(new Uint8Array(hidden), 1 + NONCE_BYTES)
    return sealed
  })

/** Dies when the key is gone, or when somebody changed or moved the file. */
export const unseal = Effect.fnUntraced(function* (
  keys: ReadonlyArray<CopyKey>,
  name: string,
  sealed: Uint8Array<ArrayBuffer>,
) {
  const found = keys.find(({ number }) => number === sealed[0])
  if (found === undefined) return yield* Effect.die("The key of this copy is missing")
  const iv = sealed.slice(1, 1 + NONCE_BYTES)
  const additionalData = named(name)
  const rest = sealed.slice(1 + NONCE_BYTES)
  return yield* Effect.promise(async () => {
    return new Uint8Array(
      await crypto.subtle.decrypt({ name: AES, iv, additionalData }, found.key, rest),
    )
  })
})
