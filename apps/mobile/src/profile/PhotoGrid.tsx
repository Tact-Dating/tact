import type { PhotoId } from "@tact/api"
import { Fragment, type ReactNode, useEffect, useMemo, useState } from "react"
import { View } from "react-native"
import { GestureDetector, usePanGesture } from "react-native-gesture-handler"
import Animated, {
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated"
import { scheduleOnRN } from "react-native-worklets"
import { moveTo, type Place, photoPlaces, placeUnder } from "./photoPlaces.ts"

const SLIDE = { mass: 1, stiffness: 320, damping: 36, overshootClamping: true }

/** Farther than this, a finger is not just pressing any more. */
const PRESS = 6

/**
 * The photos of a profile. A finger can take one to the place of another, and the
 * others make room while it is still in the air.
 */
export function PhotoGrid({
  ids,
  still = 0,
  photo,
  empty,
  onOrder,
}: {
  ids: ReadonlyArray<PhotoId>
  /** How many at the end can't be moved yet, because they are on their way. */
  still?: number
  /** `over` is the place it is over right now, while one is in the air. */
  photo: (at: number, over: number) => ReactNode
  /** What is in a place without a photo. */
  empty: (at: number) => ReactNode
  onOrder: (ids: ReadonlyArray<PhotoId>) => void
}) {
  const [width, setWidth] = useState(0)
  const places = useMemo(() => photoPlaces(width), [width])
  const order = useSharedValue(ids)
  const [inAir, setInAir] = useState<ReadonlyArray<PhotoId> | null>(null)
  const key = ids.join(" ")
  const count = ids.length - still
  // biome-ignore lint/correctness/useExhaustiveDependencies: `ids` is a new list each time, also with the same photos
  useEffect(() => {
    order.value = ids
  }, [order, key])
  return (
    <View
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      // Before it is known how wide it is, this is close.
      style={{
        marginTop: 24,
        ...(width === 0 ? { aspectRatio: 342 / 252 } : { height: places[0]?.height }),
      }}
    >
      {width > 0 && (
        <Fragment key={width}>
          {places.map(
            ({ x, y, width, height }, at) =>
              at >= ids.length && (
                <View
                  // biome-ignore lint/suspicious/noArrayIndexKey: these are places, not photos
                  key={at}
                  style={{ position: "absolute", left: x, top: y, width, height }}
                >
                  {empty(at)}
                </View>
              ),
          )}
          {ids.map((id, at) => (
            <Movable
              key={id}
              id={id}
              at={at}
              places={places}
              order={order}
              count={count}
              onAir={setInAir}
              onOrder={(ids) => onOrder(ids.slice(0, count))}
            >
              {photo(at, inAir?.includes(id) ? inAir.indexOf(id) : at)}
            </Movable>
          ))}
        </Fragment>
      )}
    </View>
  )
}

function Movable({
  id,
  at,
  places,
  order,
  count,
  onAir,
  onOrder,
  children,
}: {
  id: PhotoId
  at: number
  places: ReadonlyArray<Place>
  order: SharedValue<ReadonlyArray<PhotoId>>
  /** How many can be moved. They are the first ones. */
  count: number
  /** The order while a photo is in the air, and null when it is not any more. */
  onAir: (ids: ReadonlyArray<PhotoId> | null) => void
  onOrder: (ids: ReadonlyArray<PhotoId>) => void
  children: ReactNode
}) {
  const start = places[at] as Place
  const x = useSharedValue(start.x)
  const y = useSharedValue(start.y)
  const width = useSharedValue(start.width)
  const height = useSharedValue(start.height)
  const held = useSharedValue(false)
  /** 1 in the air, 0 in its place. */
  const lift = useSharedValue(0)
  const finger = useSharedValue({ x: 0, y: 0 })
  /** Where the finger holds the photo, as parts of its size. */
  const grip = useSharedValue({ x: 0, y: 0 })
  const before = useSharedValue<ReadonlyArray<PhotoId>>([])

  const settle = (place: Place) => {
    "worklet"
    x.value = withSpring(place.x, SLIDE)
    y.value = withSpring(place.y, SLIDE)
  }
  useAnimatedReaction(
    () => order.value.indexOf(id),
    (now, last) => {
      const place = places[now]
      if (last === null || now === last || place === undefined) return
      width.value = withSpring(place.width, SLIDE)
      height.value = withSpring(place.height, SLIDE)
      if (!held.value) settle(place)
    },
  )

  const gesture = usePanGesture({
    minDistance: PRESS,
    maxPointers: 1,
    // Alone it has nowhere to go, and the finger can scroll the screen.
    enabled: count > 1 && at < count,
    onBegin: (event) => {
      "worklet"
      grip.value = { x: event.x / width.value, y: event.y / height.value }
    },
    onActivate: () => {
      "worklet"
      before.value = order.value
      finger.value = {
        x: x.value + grip.value.x * width.value,
        y: y.value + grip.value.y * height.value,
      }
      x.value = finger.value.x
      y.value = finger.value.y
      held.value = true
      lift.value = withSpring(1, SLIDE)
    },
    onUpdate: ({ translationX, translationY }) => {
      "worklet"
      if (!held.value) return
      x.value = finger.value.x + translationX
      y.value = finger.value.y + translationY
      const to = placeUnder(places, count, x.value, y.value)
      if (to >= 0 && to !== order.value.indexOf(id)) {
        order.value = moveTo(order.value, id, to)
        scheduleOnRN(onAir, order.value)
      }
    },
    onDeactivate: ({ canceled }) => {
      "worklet"
      if (!held.value) return
      x.value = x.value - grip.value.x * width.value
      y.value = y.value - grip.value.y * height.value
      held.value = false
      lift.value = withSpring(0, SLIDE)
      if (canceled) order.value = before.value
      const place = places[order.value.indexOf(id)]
      if (place) settle(place)
      if (order.value.join() !== before.value.join()) scheduleOnRN(onOrder, order.value)
      scheduleOnRN(onAir, null)
    },
  })
  const style = useAnimatedStyle(() => ({
    position: "absolute",
    // In the air, `x` and `y` are where the finger is.
    left: x.value - (held.value ? grip.value.x * width.value : 0),
    top: y.value - (held.value ? grip.value.y * height.value : 0),
    width: width.value,
    height: height.value,
    zIndex: lift.value > 0.01 ? 1 : 0,
    transform: [{ scale: 1 + lift.value * 0.04 }],
  }))
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View collapsable={false} style={style}>
        {children}
      </Animated.View>
    </GestureDetector>
  )
}
