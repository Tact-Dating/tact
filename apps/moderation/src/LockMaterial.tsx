import { useAtomSet } from "@effect/atom-react"
import type { UserId } from "@tact/api"
import { useState } from "react"
import { LOG, Moderation, QUEUE } from "./api.ts"
import { newDecisionId } from "./newDecisionId.ts"
import { Button } from "./ui/button.tsx"
import { Confirm } from "./ui/confirm.tsx"
import { Card, CardTitle, Problem } from "./ui/parts.tsx"
import { useDecision } from "./useDecision.ts"

export const LOCKED_STEPS = [
  "Don't copy it, take a screenshot or send it to anyone, not even inside the team.",
  "Tell the person responsible for Tact at once. They report it to the police, and in Poland also to dyzurnet.pl.",
  "Don't write to the person it is about.",
]

/** For sexual material with someone under 18. */
export function LockMaterial({ about }: { about: UserId }) {
  const lock = useAtomSet(Moderation.mutation("LockMaterial"), { mode: "promiseExit" })
  const [id] = useState(() => newDecisionId(about))
  const { waiting, problem, decide } = useDecision()
  return (
    <Card>
      <CardTitle>Sexual material with someone under 18</CardTitle>
      <p className="text-sm text-muted-foreground">
        This closes the account at once and locks everything away from this page. Nothing of it is
        deleted, so the police can still get it.
      </p>
      <Problem text={problem} />
      <Confirm
        trigger={
          <Button variant="danger" className="self-start" disabled={waiting}>
            Lock the material
          </Button>
        }
        title="Lock everything about this person?"
        action="Lock and close the account"
        onConfirm={() =>
          void decide(lock({ payload: { id, about }, reactivityKeys: [QUEUE, LOG] }))
        }
      >
        <p>Nobody can see it on this page afterwards, and you can't undo it here. Then:</p>
        <ol className="flex list-decimal flex-col gap-2 pl-5">
          {LOCKED_STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </Confirm>
    </Card>
  )
}
