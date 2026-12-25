import type { Spot } from "@tact/api"
import { requireOptionalNativeModule } from "expo"

/** One place in the list under the search. */
export interface Suggestion {
  readonly name: string
  readonly address: string
  readonly spot: Spot
}

/** Apple's, by our own small native part in modules/places. Only iPhones have it. */
const phone = requireOptionalNativeModule<{
  find: (
    text: string,
    latitude: number,
    longitude: number,
  ) => Promise<ReadonlyArray<Omit<Suggestion, "spot"> & Spot>>
  nameAt: (latitude: number, longitude: number) => Promise<string | null>
}>("TactPlaces")

/** Free, and nothing of it goes through our server. */
export const findWithApple = async (
  text: string,
  { latitude, longitude }: Spot,
): Promise<ReadonlyArray<Suggestion>> => {
  const found = (await phone?.find(text, latitude, longitude).catch(() => [])) ?? []
  return found.map(({ name, address, ...spot }) => ({
    name,
    address: address === name ? "" : address,
    spot: { latitude: spot.latitude, longitude: spot.longitude },
  }))
}

/** What stands there, or null. */
export const nameByApple = async ({ latitude, longitude }: Spot) =>
  (await phone?.nameAt(latitude, longitude).catch(() => null)) ?? null
