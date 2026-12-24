import { Layer } from "effect"
import { Blocks } from "./Blocks.ts"
import { Reports } from "./Reports.ts"

/** Blocking and reporting. It needs a database, the chats and the photos. */
export const safetyLayer = Reports.layer.pipe(Layer.provideMerge(Blocks.layer))
