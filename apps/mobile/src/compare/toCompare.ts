import type { MyProfile, Photo, PhotoId } from "@tact/api"

/** Others see these, or will soon. */
const isForOthers = ({ state }: Photo) => state !== "refused" && state !== "asked"

/** The photos that a comparison would look at. The others match already. */
export const toCompare = ({ photos, matches }: MyProfile) =>
  photos.filter((photo) => isForOthers(photo) && !matches?.photos.includes(photo.id))

/** Whether a photo came after the last comparison. */
export const isNew =
  (compared: ReadonlyArray<{ readonly id: PhotoId }>) =>
  ({ id }: Photo) =>
    !compared.some((one) => one.id === id)
