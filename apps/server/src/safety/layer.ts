import { Layer } from "effect"
import { Blocks } from "./Blocks.ts"
import { Decisions } from "./Decisions.ts"
import { KeptCopies } from "./KeptCopies.ts"
import { Moderation } from "./Moderation.ts"
import { Reports } from "./Reports.ts"

/** Blocking, reporting, and what follows. It needs the accounts, the chats, the photos and
 * `MissedDates`. */
export const safetyLayer = Layer.merge(Moderation.layer, KeptCopies.layer).pipe(
  Layer.provideMerge(Reports.layer),
  Layer.provideMerge(Layer.merge(Blocks.layer, Decisions.layer)),
)
