import { useAtomMount, useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import { hasWithdrawn } from "@tact/api"
import { useEffect, useRef } from "react"
import { Platform } from "react-native"
import {
  blockedAtom,
  chatsAtom,
  diamondsAtom,
  endedChatsAtom,
  invitedAtom,
  loginsAtom,
  profileAtom,
  seenByAtom,
  startedChatsAtom,
  TactApi,
} from "./api.ts"
import { KeepNotified } from "./notifications/KeepNotified.tsx"
import { NOTIFIES } from "./notifications/phone.ts"
import { useKept } from "./offline/useReach.ts"
import { SERVER_URL } from "./server.ts"
import { sessionAtom } from "./session.ts"
import { KeepPurchases } from "./shop/KeepPurchases.tsx"
import { placeToBuy } from "./shop/useDiamonds.ts"
import { blurOf, blurOfVideo } from "./ui/blurOf.ts"
import { useLoaded } from "./useLoaded.ts"

/**
 * Loads what the settings, the chats and the own profile show, as soon as the app opens,
 * and keeps it. So those screens open complete, and nothing pops in later. All of it is
 * forgotten when the person signs out.
 */
export function KeepLoaded() {
  const session = useAtomValue(sessionAtom)
  if (session === null) return null
  return (
    <>
      <Always key={session.me.id} />
      {NOTIFIES && <KeepNotified key={`${session.me.id} notified`} />}
      {/* The server gives the rest to nobody who has withdrawn their consent. */}
      {!hasWithdrawn(session.me) && <WithConsent key={`${session.me.id} consent`} />}
    </>
  )
}

function Always() {
  useKept(loginsAtom)
  useKept(diamondsAtom)
  return null
}

function WithConsent() {
  useKept(chatsAtom)
  useAtomMount(startedChatsAtom)
  useKept(seenByAtom)
  useKept(blockedAtom)
  useKept(endedChatsAtom)
  useKept(invitedAtom)
  useMissingBlurs()
  const diamonds = useLoaded(diamondsAtom).value
  return diamonds !== undefined && placeToBuy(diamonds) === "store" ? <KeepPurchases /> : null
}

/** Pictures from before we had blurs get theirs from the phone of whoever added them. */
const useMissingBlurs = () => {
  const { value: profile } = useLoaded(profileAtom)
  const refresh = useAtomRefresh(profileAtom)
  const save = useAtomSet(TactApi.mutation("BlurPhoto"), { mode: "promiseExit" })
  const tried = useRef(new Set<string>())
  useEffect(() => {
    // Browsers can't make them.
    if (profile === undefined || Platform.OS === "web") return
    const { photos, video } = profile
    const missing = [
      ...photos.map((photo) => ({ ...photo, make: blurOf })),
      ...(video ? [{ ...video, make: blurOfVideo }] : []),
    ].filter(({ id, blur }) => blur === null && !tried.current.has(id))
    if (missing.length === 0) return
    for (const { id } of missing) tried.current.add(id)
    void (async () => {
      let some = false
      for (const { id, path, make } of missing) {
        const blur = await make(`${SERVER_URL}${path}`)
        if (blur === null) continue
        const exit = await save({ payload: { id, blur } })
        some ||= exit._tag === "Success"
      }
      if (some) refresh()
    })()
  }, [profile, refresh, save])
}
