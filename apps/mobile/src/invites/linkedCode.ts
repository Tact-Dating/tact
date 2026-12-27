import { type InviteCode, inviteCodeIn } from "@tact/api"
import { useEffect, useRef, useSyncExternalStore } from "react"

/** "tact://i/K7P4M2" from the button on the landing page, or the address of the page itself. */
const INVITATION = /(?:^|\/)i\/#?([A-Z\d]*)\/?$/i

/** Whether a link is an invitation, and the code in it unless something is wrong with that. */
export const invitationIn = (link: string): { readonly code: InviteCode | null } | null => {
  const found = INVITATION.exec(link)
  return found && { code: inviteCodeIn(found[1] ?? "") }
}

let linked: InviteCode | null = null
const listeners = new Set<() => void>()

/** A link can open the app before any screen is there, so the code waits for one. */
export const bringCode = (code: InviteCode | null) => {
  linked = code
  for (const listener of listeners) listener()
}

const onChange = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
const now = () => linked

/** Gives the code of a link that opened the app to whoever knows what to do with it, once. */
export const useLinkedCode = (take: (code: InviteCode) => void) => {
  const code = useSyncExternalStore(onChange, now, now)
  const newest = useRef(take)
  newest.current = take
  useEffect(() => {
    if (code === null) return
    bringCode(null)
    newest.current(code)
  }, [code])
}
