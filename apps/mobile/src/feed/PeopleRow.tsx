import type { FeedPerson, UserId } from "@tact/api"
import {
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
} from "react"
import { StyleSheet } from "react-native"
import { GestureDetector } from "react-native-gesture-handler"
import Animated, {
  ReduceMotion,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { scheduleOnUI } from "react-native-worklets"
import { firstSlot } from "./firstSlot.ts"
import { LONG_GLIDE, type Sideways, type Swipes, useSwipeGesture, useSwipes } from "./swiping.ts"

export interface PeopleHandle {
  /** To whoever is below, or to the end. */
  readonly goOn: () => void
  readonly toFirst: () => void
  /** For when someone else is in front all of a sudden. */
  readonly fadeIn: () => void
}

/**
 * Everyone in the feed, one below the other. Only the one in front, the one above and the
 * next two are drawn. Drawing someone takes long enough to make a glide stutter, so that waits
 * until the row stands still. The second one below is there for those who swipe on before that.
 */
export function PeopleRow({
  ref,
  people,
  height,
  endHeight,
  start,
  onFront,
  renderPerson,
  end,
}: {
  ref: Ref<PeopleHandle>
  people: ReadonlyArray<FeedPerson>
  height: number
  /** The end is not as high as a person, so part of the last one stays in sight. */
  endHeight: number
  /** Who is in front at first. Null for the end. */
  start: UserId | null
  /** Nobody is in front at the end. */
  onFront: (id: UserId | null) => void
  renderPerson: (
    person: FeedPerson,
    moves: { people: Swipes; slot: number; sideways: SharedValue<Sideways> },
  ) => ReactNode
  end: ReactNode
}) {
  const [row, setRow] = useState(() => {
    const at = people.findIndex(({ id }) => id === start)
    const front = start === null ? people.length : Math.max(0, at)
    return {
      people,
      first: 0,
      /** Where the row stands, or where it glides to. */
      front,
      /** Where it stood last. What is drawn follows this one. */
      stood: front,
    }
  })
  if (row.people !== people) {
    const first = firstSlot(row.people, people, row.first, row.front)
    setRow({ people, first, front: row.front, stood: row.front })
  }
  const { first, stood } = row
  const count = people.length

  const places = useMemo(
    () => ({
      offsetOf: (slot: number) => {
        "worklet"
        const isEnd = count > 0 && slot === first + count
        return isEnd ? (slot - 1) * height + endHeight : slot * height
      },
      closest: (slot: number) => {
        "worklet"
        return Math.min(first + count, Math.max(first, slot))
      },
      same: (slot: number) => {
        "worklet"
        return slot
      },
    }),
    [count, first, height, endHeight],
  )
  const onPlace = useCallback((front: number) => setRow((now) => ({ ...now, front })), [])
  const onThere = useCallback((stood: number) => setRow((now) => ({ ...now, stood })), [])
  const swipes = useSwipes(row.front, places, onPlace, { glide: LONG_GLIDE, onThere })
  const { gesture, sideways } = useSwipeGesture(swipes)
  useEffect(() => scheduleOnUI(swipes.keep), [swipes])

  const inFront = people[stood - first]?.id ?? null
  useEffect(() => onFront(inFront), [onFront, inFront])

  const shown = useSharedValue(1)
  const fade = useAnimatedStyle(() => ({ opacity: shown.value }))
  useImperativeHandle(ref, () => {
    const fadeIn = () => {
      "worklet"
      shown.value = 0
      shown.value = withTiming(1, { duration: 300, reduceMotion: ReduceMotion.Never })
    }
    return {
      goOn: () => scheduleOnUI(swipes.step, 1),
      fadeIn: () => scheduleOnUI(fadeIn),
      toFirst: () => {
        // Too far to go past everyone.
        scheduleOnUI(() => {
          "worklet"
          swipes.jump(first)
          fadeIn()
        })
      },
    }
  }, [swipes, shown, first])

  const slot = (key: string, at: number, content: () => ReactNode) =>
    at >= stood - 1 &&
    at <= stood + 2 && (
      <Slot key={key} at={at} height={height} offset={swipes.offset} hidden={at !== stood}>
        {content()}
      </Slot>
    )
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View collapsable={false} style={[{ flex: 1, overflow: "hidden" }, fade]}>
        {people.map((person, at) => {
          const moves = { people: swipes, slot: first + at, sideways }
          return slot(person.id, moves.slot, () => renderPerson(person, moves))
        })}
        {slot("end", first + count, () => end)}
      </Animated.View>
    </GestureDetector>
  )
}

function Slot({
  at,
  height,
  offset,
  hidden,
  children,
}: {
  at: number
  height: number
  offset: SharedValue<number>
  /** For screen readers, which would also read who is out of sight. */
  hidden: boolean
  children: ReactNode
}) {
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: at * height - offset.value }],
  }))
  return (
    <Animated.View
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}
      aria-hidden={hidden}
      style={[StyleSheet.absoluteFill, style]}
    >
      {children}
    </Animated.View>
  )
}
