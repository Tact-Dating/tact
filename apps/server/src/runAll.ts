import { Cause, Effect } from "effect"

/** Runs every job, also after one that fails. In the end it dies of all that went wrong. */
export const runAll = <E, R>(
  jobs: ReadonlyArray<Effect.Effect<unknown, E, R>>,
  options?: { readonly concurrency: number },
): Effect.Effect<void, never, R> =>
  Effect.gen(function* () {
    const failures = yield* Effect.forEach(
      jobs,
      (job) =>
        job.pipe(
          Effect.orDie,
          Effect.as<ReadonlyArray<Cause.Reason<never>>>([]),
          Effect.catchCause((cause) => Effect.succeed(cause.reasons)),
        ),
      options,
    )
    const all = failures.flat()
    if (all.length > 0) return yield* Effect.failCause(Cause.fromReasons(all))
  })
