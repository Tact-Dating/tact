import { useMemo } from "react"
import { usePanGesture } from "react-native-gesture-handler"
import {
  type SharedValue,
  useAnimatedReaction,
  useSharedValue,
  withSpring,
} from "react-native-reanimated"
import { scheduleOnRN } from "react-native-worklets"
import { stepAfter } from "./stepAfter.ts"

/** Stops without swinging back, after about a third of a second. */
const GLIDE = { mass: 1, stiffness: 320, damping: 36, overshootClamping: true }

/** Farther than this, a finger is not just pressing any more. */
const PRESS = 10

/** Where things are in a row, along one direction. All of it are worklets. */
export interface Places {
  readonly offsetOf: (place: number) => number
  /** The closest place there is. */
  readonly closest: (place: number) => number
  /** For a row without an end: the place that looks the same and has both neighbors. */
  readonly same: (place: number) => number
}

/** Moves a row in one direction. These too are worklets. */
export interface Swipes {
  readonly offset: SharedValue<number>
  /** Where the row stands, or where it glides to. */
  readonly place: SharedValue<number>
  readonly grab: () => void
  readonly drag: (traveled: number) => void
  readonly release: (traveled: number, speed: number) => void
  readonly goTo: (place: number) => void
  readonly step: (by: number) => void
  readonly jump: (place: number) => void
  /** After `places` changed. */
  readonly keep: () => void
}

/**
 * We move the rows of the feed on our own, because a scroll view of the phone holds
 * on to every finger until it stands still. For someone fast that is too late: here
 * a row can be grabbed at any moment, in any direction, while the other one glides.
 */
export function useSwipes(
  start: number,
  places: Places,
  /** Called as soon as it is clear where the row will stop. */
  onPlace: (place: number) => void,
): Swipes {
  const offset = useSharedValue(places.offsetOf(start))
  const place = useSharedValue(start)
  const goal = useSharedValue(places.offsetOf(start))
  const from = useSharedValue(0)

  return useMemo(() => {
    const { offsetOf, closest, same } = places
    const glide = (to: number, velocity: number) => {
      "worklet"
      place.value = to
      goal.value = offsetOf(to)
      offset.value = withSpring(goal.value, { ...GLIDE, velocity })
      scheduleOnRN(onPlace, to)
    }
    const center = () => {
      "worklet"
      const now = same(place.value)
      if (now === place.value) return
      const next = offset.value + offsetOf(now) - offsetOf(place.value)
      place.value = now
      offset.value = next
    }
    return {
      offset,
      place,
      grab: () => {
        "worklet"
        center()
        from.value = offset.value
      },
      drag: (traveled) => {
        "worklet"
        const least = offsetOf(closest(place.value - 1))
        const most = offsetOf(closest(place.value + 1))
        offset.value = Math.min(most, Math.max(least, from.value - traveled))
      },
      release: (traveled, speed) => {
        "worklet"
        const here = offsetOf(place.value)
        const step = stepAfter({
          moved: offset.value - here,
          before: here - offsetOf(closest(place.value - 1)),
          after: offsetOf(closest(place.value + 1)) - here,
          traveled: -traveled,
          speed: -speed,
        })
        glide(closest(place.value + step), -speed)
      },
      goTo: (to) => {
        "worklet"
        glide(closest(to), 0)
      },
      step: (by) => {
        "worklet"
        center()
        glide(closest(place.value + by), 0)
      },
      jump: (to) => {
        "worklet"
        place.value = closest(to)
        goal.value = offsetOf(place.value)
        offset.value = goal.value
        scheduleOnRN(onPlace, place.value)
      },
      keep: () => {
        "worklet"
        const now = closest(place.value)
        if (now !== place.value || offsetOf(now) !== goal.value) glide(now, 0)
      },
    }
  }, [places, onPlace, offset, place, goal, from])
}

/** What a finger does to the pages of the person in front. */
export interface Sideways {
  /** Each swipe has its own number. */
  readonly swipe: number
  readonly slot: number
  readonly traveled: number
  /** Not known until the finger is gone. */
  readonly speed: number | null
}

/**
 * One finger moves either the people or the pages of one of them, whichever it
 * starts with. While a person still glides in, they already get the swipe, and
 * not whoever is on the way out under the finger.
 */
export function useSwipeGesture(people: Swipes) {
  const sideways = useSharedValue<Sideways>({ swipe: 0, slot: 0, traveled: 0, speed: null })
  const isSideways = useSharedValue(false)
  const touched = useSharedValue({ x: 0, y: 0 })
  const gesture = usePanGesture({
    minDistance: PRESS,
    maxPointers: 1,
    onBegin: ({ absoluteX, absoluteY }) => {
      "worklet"
      touched.value = { x: absoluteX, y: absoluteY }
    },
    // The translation only starts to count here, so it can't tell the direction yet.
    onActivate: ({ absoluteX, absoluteY }) => {
      "worklet"
      const { x, y } = touched.value
      isSideways.value = Math.abs(absoluteX - x) > Math.abs(absoluteY - y)
      if (isSideways.value) {
        const swipe = sideways.value.swipe + 1
        sideways.value = { swipe, slot: people.place.value, traveled: 0, speed: null }
      } else people.grab()
    },
    onUpdate: ({ translationX, translationY }) => {
      "worklet"
      if (isSideways.value) sideways.value = { ...sideways.value, traveled: translationX }
      else people.drag(translationY)
    },
    onDeactivate: ({ translationX, translationY, velocityX, velocityY, canceled }) => {
      "worklet"
      if (isSideways.value) {
        const speed = canceled ? 0 : velocityX
        sideways.value = { ...sideways.value, traveled: translationX, speed }
      } else people.release(translationY, canceled ? 0 : velocityY)
    },
  })
  return { gesture, sideways }
}

/** Moves the pages of the person in this slot. */
export function useSideways(sideways: SharedValue<Sideways>, slot: number, pages: Swipes) {
  const last = useSharedValue(0)
  const place = useSharedValue(slot)
  useAnimatedReaction(
    () => sideways.value,
    ({ swipe, slot: to, traveled, speed }, before) => {
      // They just came, or took the slot of someone who left. What is there now was not
      // for them.
      if (before === null || place.value !== slot) {
        place.value = slot
        last.value = swipe
        return
      }
      if (to !== slot) return
      // A short swipe can begin and end before this is called for the first time.
      if (swipe !== last.value) {
        last.value = swipe
        pages.grab()
      }
      pages.drag(traveled)
      if (speed !== null) pages.release(traveled, speed)
    },
    [slot, pages],
  )
}
