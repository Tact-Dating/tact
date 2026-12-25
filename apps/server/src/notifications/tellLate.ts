import * as Cloudflare from "@alchemy.run/cloudflare"
import type { ChatId, UserId } from "@tact/api"
import { Effect, type Layer, Schema, Stream } from "effect"
import { TactInbox } from "../chat/TactInbox.ts"
import { REGION } from "../region.ts"
import { LateNotifications, PAUSES } from "./LateNotifications.ts"
import { LateNotification, Pushes } from "./Pushes.ts"

const decodeLate = Schema.decodeUnknownEffect(LateNotification)

/** One phone. Never fails, and asks for another try after a longer pause if there is one left. */
export const tellAgain = (
  message: Pick<Cloudflare.Queues.Message, "attempts" | "body" | "retry">,
  hasUnread: (who: UserId, chat: ChatId) => Effect.Effect<boolean>,
) =>
  Effect.gen(function* () {
    const late = yield* decodeLate(message.body)
    // They may have opened the chat since, or it is over.
    if (!(yield* hasUnread(late.to, late.chat))) return true
    return yield* (yield* Pushes).again(late)
  }).pipe(
    Effect.catchTag("SchemaError", (error) =>
      Effect.as(Effect.logError("A late notification can't be read", error), true),
    ),
    Effect.catchCause((cause) =>
      Effect.as(Effect.logError("A late notification was not tried", cause), false),
    ),
    Effect.flatMap((isDone) => {
      if (isDone) return Effect.void
      const pause = PAUSES[message.attempts]
      if (pause === undefined) return Effect.logError("A phone was never told of a message")
      return Effect.sync(() => message.retry({ delaySeconds: pause * 60 }))
    }),
  )

/** Makes the Worker take phones from the queue. What isn't put back is done. */
export const tellLate = <E, R>(services: Layer.Layer<Pushes, E, R>) =>
  Effect.gen(function* () {
    const inboxes = (yield* TactInbox).jurisdiction(REGION)
    yield* Cloudflare.Queues.consumeQueueMessages(
      yield* LateNotifications,
      { maxRetries: PAUSES.length - 1 },
      (messages) =>
        messages.pipe(
          Stream.mapEffect(
            (message) => tellAgain(message, (who, chat) => inboxes.getByName(who).hasUnread(chat)),
            { concurrency: 3 },
          ),
          Stream.runDrain,
          Effect.provide(services),
        ),
    )
  })
