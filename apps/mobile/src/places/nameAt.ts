import type { MapRef } from "@maplibre/maplibre-react-native"
import { metersBetween, type Spot } from "@tact/api"
import type { Feature, Position } from "geojson"
import { PLACES_BELOW, STREETS_BELOW } from "./mapStyle.ts"

/** A pin that is this close to a café means the café. In meters. */
const CLOSE_BY = 35
/** A street can be this far away from the pin. */
const NEXT_TO = 80

const north = ({ latitude, longitude }: Spot, meters: number): Spot => ({
  latitude: latitude + meters / 111_000,
  longitude,
})

/** From the pin to the nearest point of a line. Flat, because all of it is close. */
const metersToLine = (line: ReadonlyArray<Position>, spot: Spot) => {
  const wide = Math.cos((spot.latitude * Math.PI) / 180)
  const points = line.map(([longitude = 0, latitude = 0]) => [
    (longitude - spot.longitude) * wide * 111_000,
    (latitude - spot.latitude) * 111_000,
  ]) as Array<[number, number]>
  let least = Number.POSITIVE_INFINITY
  points.forEach(([x, y], index) => {
    const [fromX, fromY] = points[index - 1] ?? [x, y]
    const length = (x - fromX) ** 2 + (y - fromY) ** 2
    const along = -(fromX * (x - fromX) + fromY * (y - fromY)) / (length || 1)
    const part = Math.min(1, Math.max(0, along))
    least = Math.min(least, Math.hypot(fromX + part * (x - fromX), fromY + part * (y - fromY)))
  })
  return least
}

const metersTo = ({ geometry }: Feature, spot: Spot) => {
  switch (geometry.type) {
    case "Point": {
      const [longitude = 0, latitude = 0] = geometry.coordinates
      return metersBetween({ latitude, longitude }, spot)
    }
    case "LineString":
      return metersToLine(geometry.coordinates, spot)
    case "MultiLineString":
      return Math.min(...geometry.coordinates.map((line) => metersToLine(line, spot)))
    default:
      return Number.POSITIVE_INFINITY
  }
}

export const nearestName = (features: ReadonlyArray<Feature>, spot: Spot, within: number) => {
  let best: string | null = null
  let least = within
  for (const feature of features) {
    const name: unknown = feature.properties?.name
    const meters = metersTo(feature, spot)
    if (typeof name === "string" && meters <= least) [best, least] = [name, meters]
  }
  return best
}

/** The place at the point, or else its street. The map knows both, so nobody has to be asked. */
export const nameAt = async (map: MapRef | null, spot: Spot): Promise<string | null> => {
  if (map === null) return null
  const around = async (layer: string, meters: number) => {
    const [x, y] = await map.project([spot.longitude, spot.latitude])
    const above = north(spot, meters)
    const [, top] = await map.project([above.longitude, above.latitude])
    const far = Math.abs(y - top)
    const box: [[number, number], [number, number]] = [
      [x - far, y - far],
      [x + far, y + far],
    ]
    const found = await map.queryRenderedFeatures(box, { layers: [layer] })
    return nearestName(found, spot, meters)
  }
  try {
    return (await around(PLACES_BELOW, CLOSE_BY)) ?? (await around(STREETS_BELOW, NEXT_TO))
  } catch {
    return null
  }
}
