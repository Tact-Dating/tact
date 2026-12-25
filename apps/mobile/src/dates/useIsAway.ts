import type { DateId } from "@tact/api"
import { useRef, useState } from "react"
import type { ViewInstance } from "react-native"
import { LINE_ROOM } from "./DateLine.tsx"

/**
 * Whether the card of a date is out of sight. The list itself tells what is in sight only
 * after a finger has moved it, and new messages push the card away without one.
 */
export const useIsAway = (id: DateId | undefined) => {
  /** Around the list. */
  const frame = useRef<ViewInstance>(null)
  const card = useRef<ViewInstance>(null)
  const [found, setFound] = useState<{ id: DateId; isAway: boolean } | null>(null)

  /** To call whenever something may have moved. */
  const look = () => {
    if (id === undefined || frame.current === null) return
    const say = (isAway: boolean) =>
      setFound((before) =>
        before?.id === id && before.isAway === isAway ? before : { id, isAway },
      )
    // Lists take out what is far away.
    if (card.current === null) return say(true)
    frame.current.measureInWindow((_, top, __, height) =>
      card.current?.measureInWindow((_, cardTop, __, cardHeight) =>
        // What is left of it would lie under the line.
        say(cardTop + cardHeight < top + LINE_ROOM || cardTop > top + height),
      ),
    )
  }
  return { frame, card, look, isAway: found?.id === id && found?.isAway === true }
}
