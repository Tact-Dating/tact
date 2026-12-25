import { Effect } from "effect"
import * as Network from "expo-network"
import { AppState, Platform } from "react-native"
import { SERVER_URL } from "../server.ts"
import { type Look, makeWatch } from "./reach.ts"

/** Answers with nothing. Our server is at the same company, so nobody new hears of this phone. */
const ELSEWHERE = "https://cp.cloudflare.com/generate_204"

/** In milliseconds. A network can swallow a question without an answer. */
const ANSWERS_WITHIN = 6000

/** The status, or null when nothing came back. Browsers don't tell it for another address. */
const ask = async (url: string) => {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), ANSWERS_WITHIN)
  try {
    const { status } = await fetch(url, {
      cache: "no-store",
      signal: stop.signal,
      ...(Platform.OS === "web" && { mode: "no-cors" }),
    })
    return status
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

const look = async (): Promise<Look> => {
  const { isConnected } = await Network.getNetworkStateAsync().catch(() => ({ isConnected: true }))
  if (isConnected === false) return "noInternet"
  const status = await ask(`${SERVER_URL}/health`)
  if (status !== null) return status < 500 ? "ok" : "down"
  return (await ask(ELSEWHERE)) === null ? "noInternet" : "down"
}

/** One for the whole app. */
export const watch = makeWatch(look)

let wasConnected = true
Network.addNetworkStateListener(({ isConnected }) => {
  const connected = isConnected !== false
  if (connected === wasConnected) return
  wasConnected = connected
  watch.lookAgain()
})

AppState.addEventListener("change", (state) => {
  // Coming back, the calls themselves show whether they get through.
  if (state === "active" && watch.now() !== "ok") watch.lookAgain()
})

/** For a connection that stays: makes a new one as soon as the internet is back. */
export const reconnectOnBack = (reconnect: Effect.Effect<void>) =>
  Effect.acquireRelease(
    Effect.sync(() => watch.onBack((wasGone) => wasGone && Effect.runFork(reconnect))),
    (stop) => Effect.sync(stop),
  )

export const noticeTrouble = Effect.sync(watch.trouble)
