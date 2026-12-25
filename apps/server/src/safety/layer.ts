import { Layer } from "effect"
import { Blocks } from "./Blocks.ts"
import { Decisions } from "./Decisions.ts"
import { KeptChats } from "./KeptChats.ts"
import { Moderation } from "./Moderation.ts"
import { Reports } from "./Reports.ts"

/** Blocking, reporting, and what follows. It needs the accounts, the chats and the photos. */
export const safetyLayer = Layer.merge(Moderation.layer, KeptChats.layer).pipe(
  Layer.provideMerge(Reports.layer),
  Layer.provideMerge(Layer.merge(Blocks.layer, Decisions.layer)),
)
