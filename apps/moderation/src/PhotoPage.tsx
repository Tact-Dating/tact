import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import type { PhotoId, ReportReason, UserId } from "@tact/api"
import type { AiOpinion, PersonVerdict, ShownFile } from "@tact/api/moderation"
import { useMemo, useState } from "react"
import { AiSaid } from "./AiPage.tsx"
import { COMPARISON, LOG, Moderation, QUEUE } from "./api.ts"
import { File } from "./Files.tsx"
import { Loaded } from "./Loaded.tsx"
import { LockMaterial } from "./LockMaterial.tsx"
import { newDecisionId } from "./newDecisionId.ts"
import { RuleAndNote } from "./RuleAndNote.tsx"
import { Button } from "./ui/button.tsx"
import { Card, CardTitle, Problem } from "./ui/parts.tsx"
import { backToQueue, useDecision } from "./useDecision.ts"

export function PhotoPage({ id }: { id: PhotoId }) {
  const atom = useMemo(() => Moderation.query("OpenPhoto", { id }), [id])
  const result = useAtomValue(atom)
  const refresh = useAtomRefresh(atom)
  return (
    <Loaded result={result} onRetry={refresh}>
      {({ about, file, isInChat }) => (
        <div className="grid items-start gap-6 md:grid-cols-[3fr_2fr]">
          <File large file={file} />
          <div className="flex flex-col gap-6">
            <Card>
              <CardTitle>What should happen?</CardTitle>
              {isInChat && (
                <p className="text-sm text-muted-foreground">
                  Someone sent this in a chat, and the other person can't see it yet. If you refuse
                  it, it is deleted at once. Don't refuse sexual material with someone under 18:
                  lock it, or the police can't get it any more.
                </p>
              )}
              <DecideFile about={about} file={file} />
            </Card>
            <LockMaterial about={about} />
          </div>
        </div>
      )}
    </Loaded>
  )
}

/** Shows, blurs or refuses one photo or video. */
export function DecideFile({ about, file }: { about: UserId; file: ShownFile }) {
  const save = useAtomSet(Moderation.mutation("DecidePhoto"), { mode: "promiseExit" })
  const [decision] = useState(() => newDecisionId(about))
  const [rule, setRule] = useState<ReportReason>("sexual")
  const [note, setNote] = useState("")
  const { waiting, problem, decide } = useDecision()
  const [compared, setCompared] = useState<{ ai: AiOpinion; person: PersonVerdict } | null>(null)
  const choose = (state: PersonVerdict) =>
    void decide(
      save({
        payload: { decision, id: file.id, state, rule, note },
        reactivityKeys: [QUEUE, LOG, COMPARISON],
      }),
      (ai) => (ai === null ? backToQueue() : setCompared({ ai, person: state })),
    )
  if (compared !== null) return <AiSaid about={file.id} {...compared} />
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button disabled={waiting} onClick={() => choose("shown")}>
          Show it
        </Button>
        <Button variant="outline" disabled={waiting} onClick={() => choose("blurred")}>
          Show it blurred
        </Button>
      </div>
      <hr className="border-border" />
      <RuleAndNote rule={rule} note={note} onRule={setRule} onNote={setNote} />
      <Problem text={problem} />
      <Button
        variant="danger"
        className="self-start"
        disabled={waiting}
        onClick={() => choose("refused")}
      >
        Refuse it
      </Button>
    </>
  )
}
