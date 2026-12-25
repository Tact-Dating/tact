import { Cause, Effect } from "effect"

/**
 * The answer of a job that took as many as it takes at once, so there can be more to do. Only
 * for one that makes what it finds fewer, or it would go on for ever.
 */
export const MORE = "more"
export type More = typeof MORE | undefined

export const moreIf = (isFull: boolean): More => (isFull ? MORE : undefined)

/**
 * Runs every job, also after one that fails. In the end it dies of all that went wrong. Its own
 * answer is `MORE` when that of any job is.
 */
export const runAll = <E, R>(
  jobs: ReadonlyArray<Effect.Effect<unknown, E, R>>,
  { concurrency }: { readonly concurrency: number } = { concurrency: 1 },
): Effect.Effect<More, never, R> =>
  Effect.gen(function* () {
    const failures: Array<Cause.Reason<never>> = []
    const answers = yield* Effect.forEach(
      jobs,
      (job) =>
        job.pipe(
          Effect.orDie,
          Effect.catchCause((cause) => Effect.sync(() => void failures.push(...cause.reasons))),
        ),
      // Only this. With `discard` there would be no answers to look at.
      { concurrency },
    )
    if (failures.length > 0) return yield* Effect.failCause(Cause.fromReasons(failures))
    return moreIf(answers.includes(MORE))
  })
