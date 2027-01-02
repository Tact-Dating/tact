import { Layer } from "effect"
import { Blocks } from "./Blocks.ts"
import { Decisions } from "./Decisions.ts"
import { EmailedDeletions } from "./EmailedDeletions.ts"
import { KeptCopies } from "./KeptCopies.ts"
import { KnownPeople } from "./KnownPeople.ts"
import { LateCancels } from "./LateCancels.ts"
import { LaterDecisions } from "./LaterDecisions.ts"
import { LockedPeople } from "./LockedPeople.ts"
import { Moderation } from "./Moderation.ts"
import { Reports } from "./Reports.ts"

/** Blocking, reporting, and what follows. It needs the accounts, the chats, the photos and
 * `MissedDates`. */
export const safetyLayer = Layer.mergeAll(
  LaterDecisions.layer,
  LockedPeople.layer,
  KeptCopies.layer,
  EmailedDeletions.layer,
).pipe(
  Layer.provideMerge(Moderation.layer.pipe(Layer.provide(LateCancels.layer))),
  Layer.provideMerge(Layer.merge(Reports.layer, KnownPeople.layer)),
  Layer.provideMerge(Layer.merge(Blocks.layer, Decisions.layer)),
)
