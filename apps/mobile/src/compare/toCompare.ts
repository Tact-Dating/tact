import type { MyProfile, Photo } from "@tact/api"

/** Others see these, or will soon. */
const isForOthers = ({ state }: Photo) => state !== "refused" && state !== "asked"

/** The photos that a comparison would look at. The others match already. */
export const toCompare = ({ photos, matches }: MyProfile) =>
  photos.filter((photo) => isForOthers(photo) && !matches?.photos.includes(photo.id))
