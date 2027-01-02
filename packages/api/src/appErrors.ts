import { Schema } from "effect"

/** Where the app sends what went wrong in it. Without a sign-in, so nobody can tell who sent it. */
export const APP_ERRORS_PATH = "/app-errors"

/** In one request. */
export const MOST_APP_ERRORS = 10
/** In bytes, for all of them. */
export const MOST_APP_ERRORS_BYTES = 32_000

/**
 * All that somebody else's words could hide in is left out. An error can quote what it choked on,
 * like a message or the address of a photo, so only sentences that come from the engine or from us
 * get through, and in them only the names of things in the code.
 */
const NAME = "[A-Za-z_$][\\w$]{0,40}"
const sentences = [
  `Cannot (read|set) propert(y|ies) '${NAME}' of (undefined|null)`,
  `Cannot (read|set) propert(y|ies) of (undefined|null)( \\((reading|setting) '${NAME}'\\))?`,
  `(${NAME}\\.){0,4}${NAME} is not (a function|defined|iterable|a constructor)( \\(it is undefined\\))?`,
  `Property '${NAME}' doesn't exist`,
  "Cannot convert undefined (or null|value) to object",
  "Maximum (call stack size|update depth) exceeded",
  "Invalid time value",
  "Rendered (more|fewer) hooks than (during the previous render|expected)",
  "Minified React error #\\d{1,4}",
  "The server answered \\d{3}",
  "The file has \\d{1,12} bytes",
  "It took too long",
  "The video (can't be played|has no pictures)",
]
export const KNOWN_SENTENCE = new RegExp(`^(${sentences.join("|")})$`)

const text = (pattern: RegExp) => Schema.String.check(Schema.isPattern(pattern))

/** Something that went wrong in the app. The server refuses anything that looks different. */
export const AppError = Schema.Struct({
  /** What the app was doing, in our words. */
  what: text(/^[A-Z][A-Za-z ',]{0,79}$/),
  /** The class of the error, like "TypeError". */
  kind: text(/^[\w$.]{1,60}$/),
  /** Native parts name their errors like this: "ERR_CAMERA". */
  code: Schema.NullOr(text(/^(ERR|E)_[A-Z_]{1,60}$/)),
  message: Schema.NullOr(text(KNOWN_SENTENCE)),
  /** Functions and their places in the built app, the innermost first. */
  frames: Schema.Array(text(/^[\w$.<>[\] ]{1,60}( \d{1,9}:\d{1,9})?$/)).check(
    Schema.isMaxLength(12),
  ),
  /** The kind of screen, like "chat/[id]", never whose. */
  screen: text(/^[\w()[\]+/-]{0,80}$/),
  version: text(/^[\d.]{1,20}$/),
  /** The start of the commit that the app was built from. Empty when the build didn't say. */
  build: text(/^[0-9a-f]{0,12}$/),
  platform: Schema.Literals(["ios", "android", "web"]),
  system: text(/^[\d.]{0,20}$/),
})
export type AppError = typeof AppError.Type
