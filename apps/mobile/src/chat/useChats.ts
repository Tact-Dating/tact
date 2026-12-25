import { useAtomValue } from "@effect/atom-react"
import type { ChatSummary } from "@tact/api"
import { chatsAtom } from "../api.ts"
import { type Loaded, useLoaded } from "../useLoaded.ts"
import { savedAtom } from "./saved.ts"

/** The list of chats. Until the server has sent it, it is the one that this phone kept. */
export const useChats = (): Loaded<ReadonlyArray<ChatSummary>> => {
  const loaded = useLoaded(chatsAtom)
  const { chats } = useAtomValue(savedAtom)
  return loaded.value === undefined && chats.length > 0
    ? { ...loaded, value: chats, failed: false }
    : loaded
}
