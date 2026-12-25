import type { Spot } from "@tact/api"
import type { Ref } from "react"

export interface PlaceMapHandle {
  /** Moves the map until this is in the middle. */
  readonly show: (spot: Spot) => void
}

export interface PlaceMapProps {
  readonly ref: Ref<PlaceMapHandle>
  /** What it shows first. */
  readonly start: { readonly spot: Spot; readonly isClose: boolean }
  /** This is in the middle now. It comes many times while the map moves, also without a finger. */
  readonly onMove: (spot: Spot) => void
  /** They tapped on a place that has a name on the map. */
  readonly onPlace: (place: { readonly name: string; readonly spot: Spot }) => void
}
