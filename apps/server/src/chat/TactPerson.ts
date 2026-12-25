import * as Cloudflare from "@alchemy.run/cloudflare"
import { SqliteClient } from "@effect/sql-sqlite-do"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Context, Effect, Layer } from "effect"
import { CounterHost, MessageCounter } from "./MessageCounter.ts"

/** The Durable Object of one person. It limits what they send in all chats together, and search. */
export class TactPerson extends Cloudflare.DurableObject<
  TactPerson,
  {
    readonly countMessage: () => Effect.Effect<number>
    readonly countSearch: () => Effect.Effect<number>
    /** Deletes everything stored here, for when the account is deleted. */
    readonly forget: () => Effect.Effect<void>
  }
>()("TactEuPerson") {}

export const tactPerson = TactPerson.make(
  Effect.gen(function* () {
    const state = yield* Cloudflare.DurableObjectState

    return Effect.gen(function* () {
      const runtime = yield* Effect.context<RuntimeContext>()
      const host = CounterHost.of({
        setAlarm: (at) => state.storage.setAlarm(at).pipe(Effect.provideContext(runtime)),
        wipe: state.storage.deleteAll().pipe(Effect.provideContext(runtime)),
      })
      const services = yield* Layer.build(
        MessageCounter.layer.pipe(
          Layer.provide([
            Layer.succeed(CounterHost, host),
            SqliteClient.layer({ storage: state.raw.storage }),
          ]),
        ),
      )
      const counter = Context.get(services, MessageCounter)
      return {
        countMessage: () => counter.count,
        countSearch: () => counter.countSearch,
        forget: () => host.wipe,
        alarm: () => counter.onAlarm,
      }
    })
  }),
)
