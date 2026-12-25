import { Atom } from "effect/reactivity"
import { useEffect, useState } from "react"
import { sessionAtom } from "../session.ts"
import { type ChatCopy, chatsIn, decodeCopy, noChats } from "./chatCopy.ts"
import { readChats } from "./copyOnPhone.ts"
import { uriOf } from "./unsentFiles.ts"

/** What the phone had kept when the app opened. */
export const copyAtom = Atom.keepAlive(Atom.make<ChatCopy | null>(null))

/** The same, if it belongs to whoever is signed in. */
export const savedAtom = Atom.make((get) => {
  const copy = get(copyAtom)
  return copy !== null && copy.person === get(sessionAtom)?.me.id
    ? chatsIn(copy, Date.now(), uriOf)
    : noChats
})

/** Undefined until it was read. That takes a moment, and the app opens after it. */
export const useCopy = () => {
  const [copy, setCopy] = useState<ChatCopy | null>()
  useEffect(() => {
    void readChats().then((text) => setCopy(text === null ? null : decodeCopy(text)))
  }, [])
  return copy
}
