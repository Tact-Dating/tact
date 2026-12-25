import type { Spot } from "@tact/api"

const pointOf = ({ latitude, longitude }: Spot) => `${latitude},${longitude}`

/** Sets a pin at the point and only calls it so. iPhones before 18.4 know another link. */
export const appleMaps = (name: string, spot: Spot, version: number) =>
  version >= 18.4
    ? `https://maps.apple.com/place?coordinate=${pointOf(spot)}&name=${encodeURIComponent(name)}`
    : `https://maps.apple.com/?ll=${pointOf(spot)}&q=${encodeURIComponent(name)}`

/** Sets a pin at the point. It can't be given a name, and a search for one finds other places. */
export const googleMaps = (spot: Spot) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pointOf(spot))}`

/** For whichever app an Android phone uses. Brackets would end the name too early. */
export const anyMaps = (name: string, spot: Spot) =>
  `geo:${pointOf(spot)}?q=${pointOf(spot)}(${encodeURIComponent(name.replace(/[()]/g, ""))})`

export const openStreetMap = ({ latitude, longitude }: Spot) =>
  `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}`
