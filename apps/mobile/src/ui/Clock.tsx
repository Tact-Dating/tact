import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { Atom } from "effect/reactivity"
import { useEffect } from "react"

type ClockColor = "light" | "dark"

const asked = Atom.keepAlive(Atom.make<ReadonlyArray<{ readonly color: ClockColor }>>([]))

/**
 * Says how the clock and the battery at the top of the phone look while this is on the
 * screen. What came last wins. The layout of the app hands it on: once there are screens on
 * each other, iPhones only listen to those, and never to a `StatusBar` inside of one.
 */
export function Clock({ color }: { color: ClockColor }) {
  const ask = useAtomSet(asked)
  useEffect(() => {
    const mine = { color }
    ask((all) => [...all, mine])
    return () => ask((all) => all.filter((each) => each !== mine))
  }, [ask, color])
  return null
}

/** Only for the layout of the app. */
export const useClock = (): ClockColor => useAtomValue(asked).at(-1)?.color ?? "light"
