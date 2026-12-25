import type { Spot } from "@tact/api"
import { requireOptionalNativeModule } from "expo"

/** One place in the list under the search. */
export interface Suggestion {
  readonly key: string
  readonly name: string
  readonly address: string
  /** Null until it is picked, because every place that is opened costs something. */
  readonly spot: Spot | null
}

/** Our own small native part, in modules/places. Browsers have none. */
const phone = requireOptionalNativeModule<{
  find: (
    text: string,
    latitude: number,
    longitude: number,
  ) => Promise<ReadonlyArray<Omit<Suggestion, "key" | "spot"> & Spot>>
  nameAt: (latitude: number, longitude: number) => Promise<string | null>
}>("TactPlaces")

/** With what the phone can do alone. Free, and nothing of it goes through our server. */
export const findOnPhone = async (
  text: string,
  { latitude, longitude }: Spot,
): Promise<ReadonlyArray<Suggestion>> => {
  const found = (await phone?.find(text, latitude, longitude).catch(() => [])) ?? []
  return found.map(({ name, address, ...spot }) => ({
    key: `${name} ${spot.latitude} ${spot.longitude}`,
    name,
    address: address === name ? "" : address,
    spot: { latitude: spot.latitude, longitude: spot.longitude },
  }))
}

/** What stands at the pin, or null. */
export const nameAt = async ({ latitude, longitude }: Spot) =>
  (await phone?.nameAt(latitude, longitude).catch(() => null)) ?? null
