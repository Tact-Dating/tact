import { RegistryContext, useAtom, useAtomValue } from "@effect/atom-react"
import { type ChatId, hasWithdrawn, isClosed, type UserId } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { useContext, useEffect, useMemo, useRef } from "react"
import { AppState } from "react-native"
import { chatsAtom, startedChatsAtom, updateNeededAtom } from "../api.ts"
import { byItselfAtom } from "../dates/byItself.ts"
import { WatchArrivals } from "../dates/WatchArrivals.tsx"
import { inboxAtom } from "../inbox/atoms.ts"
import { outboxAtom } from "../offline/outbox.ts"
import { sessionAtom } from "../session.ts"
import { useNow } from "../useNow.ts"
import { rememberedAtom, useRemember } from "./atoms.ts"
import { copyOf, encodeCopy, lastEnd } from "./chatCopy.ts"
import { deleteChats, writeChatsNow, writeChatsSoon } from "./copyOnPhone.ts"
import { filesIn, keepOpen, unsent } from "./remembered.ts"
import { copyAtom } from "./saved.ts"
import { forgetFiles, forgetLeftovers, pathOf } from "./unsentFiles.ts"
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
  const registry = useContext(RegistryContext)
  useEffect(() => {
    forgetFiles(filesIn(registry.get(rememberedAtom)))
    registry.set(rememberedAtom, new Map())
    // Nothing goes out under the account of whoever signs in next.
    registry.set(outboxAtom, [])
    registry.set(copyAtom, null)
    registry.set(byItselfAtom, null)
    void deleteChats()
  }, [registry])
  return null
}

function Keep({ person, canSend }: { person: UserId; canSend: boolean }) {
  const [remembered, setRemembered] = useAtom(rememberedAtom)
  const isLoaded = AsyncResult.isSuccess(useAtomValue(chatsAtom))
  const { value: listed } = useChats()
  const started = useAtomValue(startedChatsAtom)
  const inbox = useAtomValue(inboxAtom)
  const waiting = useAtomValue(outboxAtom)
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
        now,
      ),
    )
  }, [isLoaded, remembered, chats, inbox, now, setRemembered])

  // The files of what was sent, taken back, or can't be sent any more.
  const files = useRef<ReadonlySet<string> | null>(null)
  useEffect(() => {
    const left = filesIn(remembered)
    if (files.current === null) forgetLeftovers(left)
    else forgetFiles([...files.current].filter((uri) => !left.has(uri)))
    files.current = left
  }, [remembered])

  const all = useMemo(
    () => ({ chats, inbox, remembered, waiting }),
    [chats, inbox, remembered, waiting],
  )
  // Time alone changes nothing in the copy until the next chat runs out of it.
  const end = lastEnd(all, now)
  useEffect(() => writeChatsSoon(encodeCopy(copyOf(person, all, end, pathOf))), [person, all, end])
  useEffect(() => {
    // Soon after this the phone can stop the app.
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") writeChatsNow()
    })
    return () => subscription.remove()
  }, [])

  if (!canSend) return null
  return (
    <>
      {unsent(remembered).map((id) => (
        <SendUnsent key={id} id={id} />
      ))}
      <WatchArrivals chats={remembered} />
    </>
  )
}

/** Connects to a chat that nobody has open, until the server has what was written there. */
function SendUnsent({ id }: { id: ChatId }) {
  useRemember(id)
  return null
}
