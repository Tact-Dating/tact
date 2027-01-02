import { type AppError, KNOWN_SENTENCE } from "@tact/api"

type Described = Pick<AppError, "kind" | "code" | "message" | "frames">

/** No internet, or our server is away. The app copes with that, and nobody has to repair it. */
const OUT_OF_REACH =
  /^(AbortError|TimeoutError|ConnectionLost|HttpClientError|RequestError|TransportError|RpcClientError|SocketError)$/
const NO_ANSWER =
  /network (request failed|connection was lost)|failed to fetch|fetch failed|load failed|internet connection|server can't be reached/i

const MOST_FRAMES = 12

interface Parts {
  readonly name?: unknown
  readonly _tag?: unknown
  readonly code?: unknown
  readonly message?: unknown
  readonly stack?: unknown
  readonly cause?: unknown
}
const partsOf = (error: unknown): Parts =>
  typeof error === "object" && error !== null ? (error as Parts) : {}
const textOf = (value: unknown) => (typeof value === "string" ? value : "")

/** The name of the property goes: for a list of names or answers, it can be what somebody typed. */
const withoutProperty = (message: string) =>
  message.replace(
    /^(Cannot (?:read|set) propert(?:y|ies)) (?:.* )?(of (?:undefined|null))(?: .*)?$/s,
    "$1 $2",
  )

/** "    at save (address at /data/app/index.bundle:1:2345)" becomes "save 1:2345". */
const frameOf = (line: string) => {
  const [, called = "", place = ""] =
    /^\s*at (?:async )?(?:(.*?) \((.*)\)|(?:.*))$/.exec(line) ?? []
  const name = called.replace(/[^\w$.<>[\] ]/g, "").slice(0, 60) || "anonymous"
  const at = /:(\d{1,9}:\d{1,9})$/.exec(place || line)?.[1]
  return at === undefined ? name : `${name} ${at}`
}

const framesOf = ({ stack, message }: Parts) => {
  const all = textOf(stack)
  const words = textOf(message)
  // The message stands before the calls, and can have lines of its own.
  const after = words === "" ? -1 : all.indexOf(words)
  return all
    .slice(after < 0 ? 0 : after + words.length)
    .split("\n")
    .filter((line) => /^\s*at /.test(line))
    .slice(0, MOST_FRAMES)
    .map(frameOf)
}

/**
 * What may be told about an error, see `AppError`. Null when only the connection was missing.
 * Something else than an error can be thrown too.
 */
export const describe = (error: unknown): Described | null => {
  const parts = partsOf(error)
  const cause = parts.cause === error ? undefined : parts.cause
  // Effect wraps what a promise failed with.
  if (/^Unknown(Error|Exception)$/.test(textOf(parts._tag)) && cause !== undefined) {
    return describe(cause)
  }
  const kind = textOf(parts._tag) || textOf(parts.name)
  const message = textOf(parts.message)
  if (OUT_OF_REACH.test(kind) || NO_ANSWER.test(message)) return null
  const code = textOf(parts.code)
  const sentence = withoutProperty(message)
  return {
    kind: /^[\w$.]{1,60}$/.test(kind) ? kind : "Unknown",
    code: /^(ERR|E)_[A-Z_]{1,60}$/.test(code) ? code : null,
    message: KNOWN_SENTENCE.test(sentence) ? sentence : null,
    frames: framesOf(parts),
  }
}
