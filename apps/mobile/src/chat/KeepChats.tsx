import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import { type ChatId, hasWithdrawn, isClosed, type UserId } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { useEffect, useMemo } from "react"
import { AppState } from "react-native"
import { chatsAtom, startedChatsAtom, updateNeededAtom } from "../api.ts"
import { inboxAtom } from "../inbox/atoms.ts"
import { sessionAtom } from "../session.ts"
import { useNow } from "../useNow.ts"
import { rememberedAtom, threadAtom, useRemember } from "./atoms.ts"
import { copyOf, encodeCopy, lastEnd } from "./chatCopy.ts"
import { deleteChats, writeChatsNow, writeChatsSoon } from "./copyOnPhone.ts"
import { keepOpen, unsent } from "./remembered.ts"
import { copyAtom } from "./saved.ts"
import { useChats } from "./useChats.ts"

/**
 * Keeps the chats on this phone, so that they open without a connection and after the app was
 * closed. Once nobody is signed in, or the server gives this person no chats any more, the
 * phone forgets them all.
 */
export function KeepChats() {
  const session = useAtomValue(sessionAtom)
  const updateNeeded = useAtomValue(updateNeededAtom)
  if (session === null || hasWithdrawn(session.me) || isClosed(session.me)) return <Forget />
  // The new version of the app still needs what is there.
  if (updateNeeded || session.me.next !== null || !session.me.hasProfile) return null
  return (
    <Keep
      key={session.me.id}
      person={session.me.id}
      canSend={session.me.faceCheck.state === "passed"}
    />
  )
}

function Forget() {
  const setCopy = useAtomSet(copyAtom)
  useEffect(() => {
    setCopy(null)
    void deleteChats()
  }, [setCopy])
  return null
}

function Keep({ person, canSend }: { person: UserId; canSend: boolean }) {
  const [remembered, setRemembered] = useAtom(rememberedAtom)
  const isLoaded = AsyncResult.isSuccess(useAtomValue(chatsAtom))
  const { value: listed } = useChats()
  const started = useAtomValue(startedChatsAtom)
  const inbox = useAtomValue(inboxAtom)
  const now = useNow()

  const chats = useMemo(() => {
    const known = listed ?? []
    return [...known, ...started.filter(({ id }) => !known.some((chat) => chat.id === id))]
  }, [listed, started])

  // Some can have ended while nobody looked.
  useEffect(() => {
    if (!isLoaded) return
    setRemembered(
      keepOpen(
        remembered,
        chats.map((chat) => ({ chat })),
        inbox,
      ),
    )
  }, [isLoaded, remembered, chats, inbox, setRemembered])

  const all = useMemo(() => ({ chats, inbox, remembered }), [chats, inbox, remembered])
  // Time alone changes nothing in the copy until the next chat runs out of it.
  const end = lastEnd(all, now)
  useEffect(() => writeChatsSoon(encodeCopy(copyOf(person, all, end))), [person, all, end])
  useEffect(() => {
    // Soon after this the phone can stop the app.
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") writeChatsNow()
    })
    return () => subscription.remove()
  }, [])

  return canSend ? unsent(remembered).map((id) => <SendUnsent key={id} id={id} />) : null
}

/** Connects to a chat that nobody has open, until the server has what was written there. */
function SendUnsent({ id }: { id: ChatId }) {
  useRemember(id, useAtomValue(threadAtom(id)))
  return null
}
