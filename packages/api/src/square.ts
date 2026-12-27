import { Schema } from "effect"

/** The size of a square in degrees. In Poland that is about a kilometer each way. */
const NORTH = 0.01
const EAST = 0.015

/** Kilometers in one degree to the north. To the east it is less, except at the equator. */
const DEGREE = 111.2

/**
 * A square of the map, counted from where the equator meets Greenwich. The phone
 * sends only this, so nobody, not even the server, learns where exactly someone is.
 */
export const Square = Schema.Struct({
  north: Schema.Int.check(Schema.isBetween({ minimum: -90 / NORTH, maximum: 90 / NORTH })),
  east: Schema.Int.check(Schema.isBetween({ minimum: -180 / EAST, maximum: 180 / EAST })),
})
export type Square = typeof Square.Type

export const squareOf = (latitude: number, longitude: number): Square => ({
  north: Math.floor(latitude / NORTH),
  east: Math.floor(longitude / EAST),
})

/** Its middle. */
export const spotIn = ({ north, east }: Square) => ({
  latitude: (north + 0.5) * NORTH,
  longitude: (east + 0.5) * EAST,
})

/** How wide and high a square is around here, in kilometers. */
export const squareSize = ({ north }: Square) => ({
  north: NORTH * DEGREE,
  east: EAST * DEGREE * Math.cos(((north + 0.5) * NORTH * Math.PI) / 180),
})

/** Between the middles of two squares, in whole kilometers. Never 0, which would say too much. */
export const kilometersBetween = (a: Square, b: Square) => {
  const middle = ({ north, east }: Square) =>
    [(north + 0.5) * NORTH, (east + 0.5) * EAST].map((degrees) => (degrees * Math.PI) / 180)
  const [latA = 0, lonA = 0] = middle(a)
  const [latB = 0, lonB = 0] = middle(b)
  const part =
    Math.sin((latB - latA) / 2) ** 2 +
    Math.cos(latA) * Math.cos(latB) * Math.sin((lonB - lonA) / 2) ** 2
  const angle = 2 * Math.asin(Math.min(1, Math.sqrt(part)))
  return Math.max(1, Math.round(((angle * 180) / Math.PI) * DEGREE))
}
