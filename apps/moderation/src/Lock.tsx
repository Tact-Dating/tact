import { type ReactNode, useCallback, useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { SIGN_OUT } from "./api.ts"
import { stopMoving } from "./moving.ts"
import { endSession, openSession } from "./session.ts"
import { Button } from "./ui/button.tsx"
import { DarkPage, Problem, Text, Tile, Title } from "./ui/parts.tsx"

/** Nobody touches the page for so long. */
const IDLE = 2 * 60_000

/** The sign-in that was open when the page was left. It must not open the page again. */
const LEFT = "left"
/** Where to go on after Cloudflare's login, which forgets it. */
const PLACE = "place"

const touches = ["pointerdown", "keydown", "scroll", "wheel"] as const

/**
 * Somebody may hold a phone that isn't theirs. So the page locks as soon as it is left, or when
 * nobody touches it, and only the moderator's face or finger opens it again.
 */
export function Lock({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"checking" | "open" | "locked">("checking")
  const [problem, setProblem] = useState<string | null>(null)
  const session = useRef("")

  const unlock = useCallback(async () => {
    setProblem(null)
    try {
      if (!(await endSession())) return location.assign(SIGN_OUT)
      sessionStorage.setItem(PLACE, location.hash)
      // Cloudflare stands in front of the page, so it asks before anything loads.
      location.reload()
    } catch {
      setProblem("There is no connection. The page stays locked.")
    }
  }, [])

  const check = useCallback(async () => {
    setProblem(null)
    try {
      const id = await openSession()
      if (id === null) return location.reload()
      if (id !== "" && localStorage.getItem(LEFT) === id) {
        setState("locked")
        return void unlock()
      }
      session.current = id
      localStorage.removeItem(LEFT)
      const place = sessionStorage.getItem(PLACE)
      sessionStorage.removeItem(PLACE)
      if (place !== null && location.hash === "") location.replace(place || "#")
      setState("open")
    } catch {
      setProblem("The server can’t be reached.")
    }
  }, [unlock])

  useEffect(() => void check(), [check])

  useEffect(() => {
    // Without Cloudflare Access nobody is let in anyway, and nothing could open the lock.
    if (state !== "open" || session.current === "") return
    const lock = () => {
      localStorage.setItem(LEFT, session.current)
      // At once, before the phone takes its picture of the page for the list of open apps.
      stopMoving()
      flushSync(() => setState("locked"))
      // When this fails, `unlock` does it again before anything can be seen.
      void endSession().catch(() => {})
    }
    const leave = () => {
      if (document.hidden) lock()
    }
    let timer = setTimeout(lock, IDLE)
    const touched = () => {
      clearTimeout(timer)
      timer = setTimeout(lock, IDLE)
    }
    document.addEventListener("visibilitychange", leave)
    addEventListener("pagehide", lock)
    for (const touch of touches) addEventListener(touch, touched, { passive: true, capture: true })
    return () => {
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", leave)
      removeEventListener("pagehide", lock)
      for (const touch of touches) removeEventListener(touch, touched, { capture: true })
    }
  }, [state])

  useEffect(() => {
    if (state !== "locked") return
    const comeBack = () => {
      if (!document.hidden) void unlock()
    }
    document.addEventListener("visibilitychange", comeBack)
    return () => document.removeEventListener("visibilitychange", comeBack)
  }, [state, unlock])

  if (state === "open") return children
  if (state === "checking") {
    return problem === null ? null : (
      <DarkPage ground="pine">
        <Title className="mt-24 text-[42px]">Tact moderation</Title>
        <Text className="text-[17px] text-white">{problem}</Text>
        <Button variant="butter" className="self-start" onClick={() => void check()}>
          Try again
        </Button>
      </DarkPage>
    )
  }
  return (
    <DarkPage ground="pine">
      <Tile icon="lock" color="butter" className="mt-14 size-15" />
      <Title className="text-[42px]">Locked</Title>
      <Text className="text-[17px] text-white">
        The page locks when you leave it, or don’t touch it for two minutes.
      </Text>
      <Problem text={problem} />
      <Button variant="butter" className="self-start" onClick={() => void unlock()}>
        Unlock
      </Button>
    </DarkPage>
  )
}
