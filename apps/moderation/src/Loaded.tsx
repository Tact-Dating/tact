import type { Cause } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { ReactNode } from "react"
import { problemOf } from "./api.ts"
import { Button } from "./ui/button.tsx"
import { Problem } from "./ui/parts.tsx"

/** Shows an answer of the server, or that it is on its way, or what went wrong. */
export function Loaded<A>({
  result,
  onRetry,
  children,
}: {
  result: AsyncResult.AsyncResult<A, unknown>
  onRetry: () => void
  children: (value: A) => ReactNode
}) {
  if (AsyncResult.isSuccess(result)) return children(result.value)
  if (AsyncResult.isFailure(result) && !result.waiting) {
    return <Failed cause={result.cause} onRetry={onRetry} />
  }
  return <p className="text-muted-foreground">Loading</p>
}

const Failed = ({ cause, onRetry }: { cause: Cause.Cause<unknown>; onRetry: () => void }) => (
  <div className="flex flex-col items-start gap-3">
    <Problem text={problemOf(cause)} />
    <Button variant="outline" onClick={onRetry}>
      Try again
    </Button>
  </div>
)
