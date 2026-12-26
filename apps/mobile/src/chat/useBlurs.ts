import type { Message, MessageId } from "@tact/api"
import { Effect } from "effect"
import { useEffect, useState } from "react"
import { Platform } from "react-native"
import { SERVER_URL } from "../server.ts"
import { blurOf, blurOfVideo } from "../ui/blurOf.ts"
import type { LiveChat } from "./liveChat.ts"
import type { Thread } from "./thread.ts"

/** The address of a photo or round video that is there, but has no blur. */
const withoutBlur = ({ photo, clip }: Message) => {
  const file = photo ?? (clip?.kind === "circle" ? clip : null)
  const isThere = file?.state === "shown" || file?.state === "blurred"
  return isThere && file.blur === null ? `${SERVER_URL}${file.path}` : null
}

/** Once for each is enough while the app is open. */
const tried = new Set<MessageId>()

/** Own photos and round videos that were sent without a blur get theirs from this phone. */
export const useMissingBlurs = ({ me, messages, phase }: Thread, live: LiveChat | null) => {
  useEffect(() => {
    // Browsers can't make them.
    if (live === null || phase !== "open" || Platform.OS === "web") return
    const missing = messages.flatMap((message) => {
      const uri = message.from === me && !tried.has(message.id) ? withoutBlur(message) : null
      return uri === null
        ? []
        : [{ id: message.id, uri, make: message.photo ? blurOf : blurOfVideo }]
    })
    for (const { id } of missing) tried.add(id)
    void (async () => {
      for (const { id, uri, make } of missing) {
        const blur = await make(uri)
        if (blur !== null) Effect.runFork(live.addBlur(id, blur))
      }
    })()
  }, [live, me, messages, phase])
}

/** The blur of a round video on this phone. Null until it is made. */
export const useBlurOfVideo = (uri: string | null) => {
  const [made, setMade] = useState<{ uri: string; blur: string | null } | null>(null)
  useEffect(() => {
    if (uri === null) return
    let left = false
    void blurOfVideo(uri).then((blur) => {
      if (!left) setMade({ uri, blur })
    })
    return () => {
      left = true
    }
  }, [uri])
  return made?.uri === uri ? made.blur : null
}
