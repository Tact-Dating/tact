import { useAtomSet } from "@effect/atom-react"
import { MAX_APPEAL_NOTE } from "@tact/api"
import { useId, useState } from "react"
import { addressOf, goOnTo } from "./address.ts"
import { LOG, Moderation, QUEUE } from "./api.ts"
import type { About } from "./CasePage.tsx"
import { Button } from "./ui/button.tsx"
import { Chip, Foot, Page, Problem, Text, Textarea, Title, Top } from "./ui/parts.tsx"
import { useDecision } from "./useDecision.ts"
import { dayOf, measures } from "./words.ts"

/** Whoever has deleted the account can't appeal in the app, so they write to us. */
export function EmailAppeal({ its, name }: About) {
  const send = useAtomSet(Moderation.mutation("WriteDownAppeal"), { mode: "promiseExit" })
  const { waiting, problem, decide } = useDecision()
  const field = useId()
  const [note, setNote] = useState("")
  const all = its.decisions.filter(({ canAppeal }) => canAppeal)
  const [id, setId] = useState(all[0]?.id)
  return (
    <Page>
      <Top back={addressOf({ at: "case", id: its.about, step: "all" })} />
      <Title>What does {name} write?</Title>
      {id === undefined ? (
        <Text>There is no decision about {name} that could still be looked at again.</Text>
      ) : (
        <>
          <Text className="text-ink">Which decision is it about?</Text>
          <div className="flex flex-wrap gap-2">
            {all.map((each) => (
              <Chip key={each.id} on={each.id === id} onClick={() => setId(each.id)}>
                {measures[each.measure]}, {dayOf(each.decidedAt)}
              </Chip>
            ))}
          </div>
          <label htmlFor={field} className="text-sm text-soft">
            Paste it from the email
          </label>
          <Textarea
            id={field}
            value={note}
            maxLength={MAX_APPEAL_NOTE}
            className="min-h-40 bg-white"
            onChange={(event) => setNote(event.target.value)}
          />
          <Text>
            Make sure that the email really comes from the address {name} signs in with. Tell nobody
            else that it was ever used here.
          </Text>
          <Foot>
            <Problem text={problem} />
            <Button
              disabled={waiting || note.trim() === ""}
              onClick={() =>
                void decide(
                  () => send({ payload: { id, note: note.trim() }, reactivityKeys: [QUEUE, LOG] }),
                  () => goOnTo({ at: "todo" }),
                )
              }
            >
              Put it on my list
            </Button>
            {its.now === null && (
              <Text className="text-sm">
                {name} has no account any more, so send your answer by email too.
              </Text>
            )}
          </Foot>
        </>
      )}
    </Page>
  )
}
