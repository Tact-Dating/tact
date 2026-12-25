import { useEffect, useState } from "react"

/** Most things are there before this, and then nobody has to see a shape. In milliseconds. */
export const SHAPES_AFTER = 400

/** How long shapes take to come. */
export const SHAPES_COME = 200

/** Shapes that came stay at least this long, or they look like a glitch. */
export const SHAPES_STAY = 700

/**
 * Whether shapes stand in the place of something. They do while it is `waiting`, and a
 * little longer when they came just before the end. `Breathing` shows nothing before
 * `SHAPES_AFTER`, so something that loads fast never flashes.
 */
export const useShapes = (waiting: boolean) => {
  const [phase, setPhase] = useState<"none" | "visible" | "seen">("none")
  useEffect(() => {
    if (!waiting) return
    setPhase("none")
    const timer = setTimeout(() => setPhase("visible"), SHAPES_AFTER)
    return () => clearTimeout(timer)
  }, [waiting])
  useEffect(() => {
    if (phase !== "visible") return
    const timer = setTimeout(() => setPhase("seen"), SHAPES_STAY)
    return () => clearTimeout(timer)
  }, [phase])
  return waiting || phase === "visible"
}

/** True once something has lasted for so long. For what isn't worth a word when it is short. */
export const useLasting = (now: boolean, milliseconds: number) => {
  const [lasts, setLasts] = useState(false)
  useEffect(() => {
    if (!now) return
    const timer = setTimeout(() => setLasts(true), milliseconds)
    return () => {
      clearTimeout(timer)
      setLasts(false)
    }
  }, [now, milliseconds])
  return now && lasts
}
