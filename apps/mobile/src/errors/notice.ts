import { APP_ERRORS_PATH, type AppError } from "@tact/api"
import Constants from "expo-constants"
import { File, Paths } from "expo-file-system"
import { Platform } from "react-native"
import { SERVER_URL } from "../server.ts"
import { storage } from "../storage.ts"
import { describe } from "./describe.ts"
import { makeWaiting } from "./waiting.ts"

const KEY = "tact-app-errors"
const file = () => new File(Paths.cache, KEY)
const ANSWER = "tact-error-reports"

/** One for the whole app. */
export const reports = makeWaiting({
  allowed: () => {
    const answer = storage.read(ANSWER)
    return answer === "yes" || answer === "no" ? answer : null
  },
  allow: (allowed) => (allowed === null ? storage.remove(ANSWER) : storage.write(ANSWER, allowed)),
  read: () => {
    if (Platform.OS === "web") return localStorage.getItem(KEY)
    return file().exists ? file().textSync() : null
  },
  write: (text) => {
    if (Platform.OS === "web") {
      if (text === null) localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, text)
    } else if (text !== null) file().writeSync(text)
    else if (file().exists) file().delete()
  },
  // Not one of the other calls, because those say who is signed in.
  send: async (errors) => {
    const { status } = await fetch(SERVER_URL + APP_ERRORS_PATH, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(errors),
      credentials: "omit",
    })
    return status < 500
  },
})

let screen = ""
/** Only the kind of screen, like "chat/[id]". */
export const nowOn = (kind: string) => {
  screen = kind
}

/** Like `notice`, for what is in the console already. */
export const keepError = (what: string, error: unknown) => {
  const described = describe(error)
  if (described === null) return
  reports.add({
    what,
    ...described,
    screen: /^[\w()[\]+/-]{0,80}$/.test(screen) ? screen : "",
    version: Constants.expoConfig?.version ?? "0",
    build: /^[0-9a-f]+/.exec(process.env.EXPO_PUBLIC_BUILD ?? "")?.[0].slice(0, 12) ?? "",
    platform: Platform.OS as AppError["platform"],
    system: /^[\d.]+/.exec(String(Platform.Version ?? ""))?.[0].slice(0, 20) ?? "",
  })
}

/**
 * For something that went wrong in a way it never should. We get to know about it if they agreed, see "Errors in
 * the app" in the README. `what` is a fixed sentence of letters, never with a value in it.
 */
export const notice = (what: string, error: unknown) => {
  console.warn(what, error)
  keepError(what, error)
}
