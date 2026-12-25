import * as Cloudflare from "@alchemy.run/cloudflare"
import { Effect } from "effect"
import { REGION } from "../region.ts"
import type { LateNotification } from "./Pushes.ts"

/** Minutes before each try after the first, which the chat makes at once. */
export const PAUSES = [1, 5, 15, 30] as const

/**
 * Phones that Apple or Google didn't take a notification for. Holds only ids. The region
 * can't be changed later.
 */
export const LateNotifications = Cloudflare.Queues.Queue("late-notifications", {
  jurisdiction: REGION,
})

/** Puts them into the queue, for a try after the first pause. */
export const addLate = (
  queue: Cloudflare.Queues.WriteQueueClient,
  late: ReadonlyArray<LateNotification>,
) =>
  Effect.flatMap(queue.raw, (raw) =>
    // Alchemy's own `sendBatch` can't say when.
    Effect.tryPromise(() =>
      raw.sendBatch(
        late.map((body) => ({ body })),
        { delaySeconds: PAUSES[0] * 60 },
      ),
    ),
  )
