import { Data, Duration, Effect, Queue, Ref, type Scope } from "effect"

export class ConnectionLost extends Data.TaggedError("ConnectionLost") {}

/** Half a second at first, doubling to 15 seconds while the server stays away. */
const waitBefore = (attempt: number) => Duration.millis(Math.min(500 * 2 ** attempt, 15_000))

/**
 * Runs a connection again whenever it is lost, until it succeeds, which means that
 * nothing more will come, or the scope closes. The connection runs `connected` once
 * the server answered, and `onLost` runs each time that a connection breaks or doesn't come.
 */
export const keepConnected = Effect.fnUntraced(function* <E, R>(
  connection: (connected: Effect.Effect<void>) => Effect.Effect<void, E, R | Scope.Scope>,
  onLost: Effect.Effect<void> = Effect.void,
) {
  const restarts = yield* Queue.sliding<void>(1)
  const failedAttempts = yield* Ref.make(0)
  const once = Effect.raceFirst(
    Effect.scoped(connection(Ref.set(failedAttempts, 0))),
    Queue.take(restarts).pipe(Effect.andThen(Effect.fail(new ConnectionLost()))),
  )
  const untilOver: Effect.Effect<void, never, Exclude<R, Scope.Scope>> = once.pipe(
    Effect.catchCause(() =>
      Effect.gen(function* () {
        yield* onLost
        const attempt = yield* Ref.getAndUpdate(failedAttempts, (count) => count + 1)
        // Waking the phone skips the rest of the wait.
        yield* Effect.raceFirst(Effect.sleep(waitBefore(attempt)), Queue.take(restarts))
        yield* untilOver
      }),
    ),
  )
  yield* Effect.forkScoped(untilOver)
  /** Drops the connection and makes a new one, for when the phone wakes up. */
  return { reconnect: Effect.asVoid(Queue.offer(restarts, undefined)) }
})
