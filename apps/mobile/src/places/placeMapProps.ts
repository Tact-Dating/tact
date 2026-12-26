import type { Spot } from "@tact/api"
import type { Ref } from "react"

export interface PlaceMapHandle {
  /** Moves the map until this is in the middle. */
  readonly show: (spot: Spot) => void
  /** What stands there: a name or a street. Null if the map doesn't show one. */
  readonly nameAt: (spot: Spot) => Promise<string | null>
}

export interface PlaceMapProps {
  readonly ref: Ref<PlaceMapHandle>
  /** What it shows first. */
  readonly start: { readonly spot: Spot; readonly isClose: boolean }
  /** This is in the middle now. It comes many times while the map moves, also without a finger. */
  readonly onMove?: (spot: Spot) => void
  /** Marks where it started, with this name. Without it, the middle is what counts. */
  readonly pin?: string
}
