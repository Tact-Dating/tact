import { Layer } from "effect"
import { Badges } from "./Badges.ts"
import { PhotoMatches } from "./PhotoMatches.ts"
import { Photos } from "./Photos.ts"
import { Profiles } from "./Profiles.ts"

/** Everything about profiles. It needs a database, a place for pictures, and a check for them. */
export const profilesLayer = Profiles.layer.pipe(
  Layer.provideMerge(Layer.mergeAll(Photos.layer, Badges.layer, PhotoMatches.layer)),
)
