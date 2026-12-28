import type { MyProfile } from "@tact/api"

/** The photos and the video of the own profile that nobody has decided about yet. */
export const inCheck = (profile: Pick<MyProfile, "photos" | "video"> | undefined) =>
  [...(profile?.photos ?? []), ...(profile?.video ? [profile.video] : [])]
    .filter(({ state }) => state === "checking" || state === "asked")
    .map(({ id }) => id)
