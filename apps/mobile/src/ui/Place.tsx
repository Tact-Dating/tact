import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useState,
} from "react"
import { Animated, useWindowDimensions } from "react-native"
import { UNDER } from "./movement.ts"
import { useReducedMotion } from "./useReducedMotion.ts"

export interface Standing {
  /** Whoever opened it has already taken it away, so it moves out. */
  readonly leaving: boolean
  /** A newer screen comes in over it. */
  readonly covered: boolean
  /** From 0 to 1, how far the app behind it has moved to the side. */
  readonly behind: Animated.Value
  readonly fades: boolean
  readonly onGone: () => void
}
type Draw = (standing: Standing) => ReactNode
interface Placed {
  readonly id: string
  readonly kind: "sheet" | "screen"
  readonly draw: Draw
  readonly leaving: boolean
}

const Place = createContext<Dispatch<SetStateAction<ReadonlyArray<Placed>>>>(() => undefined)

/**
 * Draws sheets and `CoverScreen`s over the whole app. They can move out here although the
 * screen that opened them has already taken them away, or is gone itself.
 */
export function OverPlace({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions()
  const fades = useReducedMotion()
  const [all, setAll] = useState<ReadonlyArray<Placed>>([])
  const [behind] = useState(() => new Animated.Value(0))
  const takeAway = useCallback(
    (gone: string) => setAll((all) => all.filter(({ id }) => id !== gone)),
    [],
  )
  const translateX = behind.interpolate({ inputRange: [0, 1], outputRange: [0, -UNDER * width] })
  return (
    <Place.Provider value={setAll}>
      <Animated.View style={{ flex: 1, transform: [{ translateX }] }}>{children}</Animated.View>
      {all.map(({ id, draw, leaving }, at) => (
        <Drawn
          key={id}
          id={id}
          draw={draw}
          leaving={leaving}
          covered={all.slice(at + 1).some((each) => each.kind === "screen" && !each.leaving)}
          behind={behind}
          fades={fades}
          onGone={takeAway}
        />
      ))}
    </Place.Provider>
  )
}

function Drawn({
  id,
  draw,
  onGone,
  ...standing
}: Omit<Standing, "onGone"> & { id: string; draw: Draw; onGone: (id: string) => void }) {
  const gone = useCallback(() => onGone(id), [onGone, id])
  return draw({ ...standing, onGone: gone })
}

/** Keeps something in the place above for as long as the caller is there. */
export function usePlaced(kind: Placed["kind"], draw: Draw) {
  const id = useId()
  const setAll = useContext(Place)
  useLayoutEffect(() => {
    const placed = { id, kind, draw, leaving: false }
    setAll((all) =>
      all.some((each) => each.id === id)
        ? all.map((each) => (each.id === id ? placed : each))
        : [...all, placed],
    )
  }, [setAll, id, kind, draw])
  useLayoutEffect(
    () => () =>
      setAll((all) => all.map((each) => (each.id === id ? { ...each, leaving: true } : each))),
    [setAll, id],
  )
}
