import { metersBetween, type Spot } from "@tact/api"
import type { LocationObject, LocationPermissionResponse } from "expo-location"

/** What came of "I'm here". */
export type Look = "here" | "far" | "notAllowed" | "notSure"

/** In meters. Cafés have gardens, and a pin is rarely exactly at the door. */
const NEAR = 150
/** A phone that is less sure than this could be anywhere around. */
const LEAST_SURE = 200

/** From here on it is worth the battery to look closely. Trams and cars need a few minutes for it. */
const CLOSE = 2_000

/** Phones let people share only roughly where they are, and that is not enough here. */
export const isExact = ({ granted, ios, android }: LocationPermissionResponse) =>
  granted && ios?.accuracy !== "reduced" && android?.accuracy !== "coarse"

/** Whether they are almost there, or could be. */
export const isClose = (spot: Spot, { coords }: LocationObject) =>
  metersBetween(spot, coords) - (coords.accuracy ?? Number.POSITIVE_INFINITY) < CLOSE

/** Nothing of this leaves the phone. */
export const amThere = (spot: Spot, { coords, mocked }: LocationObject): Look => {
  // Another app says where the phone is.
  if (mocked === true) return "notSure"
  const away = metersBetween(spot, coords)
  const unsure = coords.accuracy ?? Number.POSITIVE_INFINITY
  if (away > NEAR + LEAST_SURE) return unsure > away ? "notSure" : "far"
  if (unsure > LEAST_SURE) return "notSure"
  return away <= NEAR + unsure ? "here" : "far"
}
