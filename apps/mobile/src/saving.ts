import { useAtomSet } from "@effect/atom-react"
import { useEffect, useRef } from "react"
import { AppState } from "react-native"
import { notSavedAtom } from "./offline/outbox.ts"
import { useTexts } from "./texts/useTexts.ts"

/** In milliseconds. A slider changes many times before the finger is up. */
const SETTLES = 400

/**
 * Saves what someone changes on a screen without a button for it: once it stands
 * still, and at the latest when they leave the screen or the app.
 *
 * Typed words wait until they leave (`typing`), or others could read half a sentence.
 * What can't be saved is dropped on the way out, and a note says why.
 */
export const useSaving = <A>({
  value,
  typing = false,
  wrong = null,
  off = false,
  save,
  onTakenBack,
}: {
  value: A
  typing?: boolean
  /** Why it can't be saved like this. */
  wrong?: string | null
  /** For screens that also have a button, in sign-up. */
  off?: boolean
  /** Says if it was saved. */
  save: (value: A) => Promise<boolean>
  /** Has to put the screen back to what is saved. */
  onTakenBack?: (() => void) | undefined
}) => {
  const texts = useTexts()
  const tell = useAtomSet(notSavedAtom)
  const key = JSON.stringify(value)
  const saved = useRef(key)
  const left = useRef(false)

  const saveNow = () => {
    if (off || wrong !== null || key === saved.current) return
    saved.current = key
    void save(value).then((done) => {
      if (done || left.current) return
      // Whatever was changed since then is still worth saving.
      newest.current.leave()
      onTakenBack?.()
    })
  }
  const leave = () => {
    if (off || key === saved.current) return
    if (wrong === null) return saveNow()
    saved.current = key
    tell(texts.problems.dropped(wrong))
  }
  const newest = useRef({ saveNow, leave })
  newest.current = { saveNow, leave }

  // biome-ignore lint/correctness/useExhaustiveDependencies: every change starts the wait again
  useEffect(() => {
    if (typing) return
    const timer = setTimeout(() => newest.current.saveNow(), SETTLES)
    return () => clearTimeout(timer)
  }, [key, typing])

  useEffect(() => {
    left.current = false
    const app = AppState.addEventListener("change", (state) => {
      if (state !== "active") newest.current.saveNow()
    })
    return () => {
      app.remove()
      left.current = true
      newest.current.leave()
    }
  }, [])

  /** For the way back, so that the screen behind already shows the change. */
  return leave
}
