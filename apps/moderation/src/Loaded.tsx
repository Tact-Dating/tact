import type { Cause } from "effect"
import { AsyncResult } from "effect/reactivity"
import { type ReactNode, useRef } from "react"
import { addressOf } from "./address.ts"
import { problemOf } from "./api.ts"
import { Button } from "./ui/button.tsx"
import { cn } from "./ui/cn.ts"
import { Problem } from "./ui/parts.tsx"

/** Shows an answer of the server, or that it is on its way, or what went wrong. */
export function Loaded<A>({
  result,
  onRetry,
  waiting,
  children,
}: {
  result: AsyncResult.AsyncResult<A, unknown>
  onRetry: () => void
  /** Instead of "Loading", what stays as it is when the answer comes. */
  waiting?: ReactNode
  children: (value: A) => ReactNode
}) {
  // What was there from the beginning moves with its page.
  const cameLater = useRef(false)
  if (AsyncResult.isSuccess(result)) {
    return (
      <div
        className={cn(
          "flex min-w-0 flex-col gap-[inherit]",
          cameLater.current && !waiting && "animate-fade",
        )}
      >
        {children(result.value)}
      </div>
    )
  }
  cameLater.current = true
  if (AsyncResult.isFailure(result) && !result.waiting) {
    return <Failed cause={result.cause} onRetry={onRetry} />
  }
  return waiting ?? <p className="animate-late px-6 py-8 text-soft">Loading</p>
}

const Failed = ({ cause, onRetry }: { cause: Cause.Cause<unknown>; onRetry: () => void }) => (
  <div className="flex flex-col items-start gap-4 px-6 py-8">
    <Problem text={problemOf(cause)} />
    <div className="flex flex-wrap gap-2.5">
      <Button onClick={onRetry}>Try again</Button>
      <Button asChild variant="line">
        <a href={addressOf({ at: "todo" })}>Back to the list</a>
      </Button>
    </div>
  </div>
)
