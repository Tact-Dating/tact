import { useAtomSet } from "@effect/atom-react"
import { type DecisionId, MAX_APPEAL_NOTE, type UserId } from "@tact/api"
import { useId, useState } from "react"
import { addressOf } from "./address.ts"
import { LOG, Moderation, problemIn, QUEUE } from "./api.ts"
import { Button } from "./ui/button.tsx"
import { Card, CardTitle, Input, Problem, Textarea } from "./ui/parts.tsx"
import { useDecision } from "./useDecision.ts"
import { shortId } from "./words.ts"

/** Whoever has deleted the account can't appeal in the app, so they write to us. */
export function FindDecided() {
  const find = useAtomSet(Moderation.mutation("FindDecided"), { mode: "promiseExit" })
  const field = useId()
  const [login, setLogin] = useState("")
  const [found, setFound] = useState<ReadonlyArray<UserId> | null>(null)
  const [waiting, setWaiting] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const search = async () => {
    setWaiting(true)
    const exit = await find({ payload: { login }, reactivityKeys: [LOG] })
    setWaiting(false)
    setProblem(problemIn(exit))
    setFound(exit._tag === "Success" ? exit.value : null)
  }
  return (
    <Card>
      <CardTitle>An appeal came by email?</CardTitle>
      <p className="text-sm text-muted-foreground">
        Find the decision by the login it is about, and write the appeal down there. First make sure
        that the login is really theirs, and tell nobody else that it was ever used here.
      </p>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          void search()
        }}
      >
        <label htmlFor={field} className="flex flex-col gap-1.5 text-sm">
          Phone number with country code, or email address
          <Input
            id={field}
            value={login}
            autoComplete="off"
            onChange={(event) => setLogin(event.target.value)}
          />
        </label>
        <Problem text={problem} />
        <Button
          type="submit"
          variant="outline"
          className="self-start"
          disabled={waiting || login.trim().length < 5}
        >
          Find the decision
        </Button>
      </form>
      {found?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          There is no decision about anybody with this login.
        </p>
      )}
      {found?.map((id) => (
        <a key={id} href={addressOf({ at: "case", id })} className="text-sm underline">
          Open the case of person {shortId(id)}
        </a>
      ))}
    </Card>
  )
}

export function WriteDownAppeal({ id }: { id: DecisionId }) {
  const send = useAtomSet(Moderation.mutation("WriteDownAppeal"), { mode: "promiseExit" })
  const { waiting, problem, decide } = useDecision()
  const field = useId()
  const [isOpen, setIsOpen] = useState(false)
  const [note, setNote] = useState("")
  if (!isOpen) {
    return (
      <Button
        variant="link"
        size="small"
        className="self-start px-0"
        onClick={() => setIsOpen(true)}
      >
        They appeal by email
      </Button>
    )
  }
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        void decide(send({ payload: { id, note }, reactivityKeys: [QUEUE, LOG] }))
      }}
    >
      <label htmlFor={field}>What do they say? It then waits with the other appeals.</label>
      <Textarea
        id={field}
        value={note}
        maxLength={MAX_APPEAL_NOTE}
        onChange={(event) => setNote(event.target.value)}
      />
      <Problem text={problem} />
      <div className="flex gap-2">
        <Button type="submit" size="small" disabled={waiting || note.trim() === ""}>
          Write it down
        </Button>
        <Button variant="outline" size="small" onClick={() => setIsOpen(false)}>
          Go back
        </Button>
      </div>
    </form>
  )
}
