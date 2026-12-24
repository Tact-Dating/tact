/** Where a photo lies among the others. */
export interface Place {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

const GAP = 10

/** The main photo is big, and the two others are one below the other on its right. */
export const photoPlaces = (width: number): ReadonlyArray<Place> => {
  const main = ((width - GAP) * 224) / 332
  const height = (main * 302) / 224
  const x = main + GAP
  const small = { width: width - x, height: (height - GAP) / 2 }
  return [
    { x: 0, y: 0, width: main, height },
    { x, y: 0, ...small },
    { x, y: small.height + GAP, ...small },
  ]
}

/** Which of the first `count` places a finger is over, or -1. */
export const placeUnder = (
  places: ReadonlyArray<Place>,
  count: number,
  x: number,
  y: number,
): number => {
  "worklet"
  return places
    .slice(0, count)
    .findIndex(
      (place) =>
        x >= place.x && x <= place.x + place.width && y >= place.y && y <= place.y + place.height,
    )
}

/** The others move up or down to make room. */
export const moveTo = <A>(all: ReadonlyArray<A>, one: A, at: number): ReadonlyArray<A> => {
  "worklet"
  const others = all.filter((each) => each !== one)
  return [...others.slice(0, at), one, ...others.slice(at)]
}
