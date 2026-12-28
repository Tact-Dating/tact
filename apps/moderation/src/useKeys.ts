import { useEffect, useRef } from "react"

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.matches("input, textarea, select")

/** On a computer, the keys 1, 2, 3 and so on give the answers. */
export const useKeys = (answers: ReadonlyArray<() => void>, isOn = true) => {
  const latest = useRef(answers)
  latest.current = answers
  useEffect(() => {
    if (!isOn) return
    const press = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
      if (isTyping(event.target)) return
      latest.current[Number(event.key) - 1]?.()
    }
    addEventListener("keydown", press)
    return () => removeEventListener("keydown", press)
  }, [isOn])
}
