import { Cause, Effect } from "effect"

/** Runs every job, also after one that fails. In the end it dies of all that went wrong. */
export const runAll = <E, R>(
  jobs: ReadonlyArray<Effect.Effect<unknown, E, R>>,
  { concurrency }: { readonly concurrency: number } = { concurrency: 1 },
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
      // Only this. With `discard` there would be no results to look at.
      { concurrency },
    )
    const all = failures.flat()
    if (all.length > 0) return yield* Effect.failCause(Cause.fromReasons(all))
  })
