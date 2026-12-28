import { useAtom, useAtomValue } from "@effect/atom-react"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"
import { AiPage } from "./AiPage.tsx"
import { addressOf, usePlace } from "./address.ts"
import { isWrongKey, keyAtom, queueAtom } from "./api.ts"
import { CasePage } from "./CasePage.tsx"
import { KeptPage } from "./KeptPage.tsx"
import { LogPage } from "./LogPage.tsx"
import { PhotoPage } from "./PhotoPage.tsx"
import { QueuePage } from "./QueuePage.tsx"
import { ScoresPage } from "./ScoresPage.tsx"
import { Button } from "./ui/button.tsx"
import { Card, Input, Problem } from "./ui/parts.tsx"

export function App() {
  const key = useAtomValue(keyAtom)
  return key === null ? <SignIn wrong={false} /> : <Inside />
}

function SignIn({ wrong }: { wrong: boolean }) {
  const [, setKey] = useAtom(keyAtom)
  const [typed, setTyped] = useState("")
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-6">
      <Card>
        <h1 className="text-xl font-semibold">Tact moderation</h1>
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (typed.trim() !== "") setKey(typed.trim())
          }}
        >
          <label htmlFor="key" className="text-sm text-muted-foreground">
            Your private key
          </label>
          <Input
            id="key"
            type="password"
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          <Problem text={wrong ? "This key doesn't work." : null} />
          <Button type="submit">Sign in</Button>
        </form>
      </Card>
    </main>
  )
}

function Inside() {
  const [, setKey] = useAtom(keyAtom)
  const place = usePlace()
  const result = useAtomValue(queueAtom)
  if (AsyncResult.isFailure(result) && isWrongKey(result.cause)) return <SignIn wrong />
  const name = AsyncResult.isSuccess(result) ? result.value.moderator : ""
  const hasScores = AsyncResult.isSuccess(result) && result.value.hasScores
  const hasAi = AsyncResult.isSuccess(result) && result.value.whoLooks?.hasAi === true
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-2 border-b border-border pb-4">
        <h1 className="mr-4 text-lg font-semibold">Tact moderation</h1>
        <nav className="flex flex-wrap gap-1">
          <Tab at="queue" now={place.at === "queue"} label="Waiting" />
          <Tab at="kept" now={place.at === "kept"} label="Kept copies" />
          <Tab at="log" now={place.at === "log"} label="Log" />
          {hasAi && <Tab at="ai" now={place.at === "ai"} label="AI check" />}
          {hasScores && <Tab at="scores" now={place.at === "scores"} label="Scores" />}
        </nav>
        <span className="ml-auto text-sm text-muted-foreground">{name}</span>
        <Button variant="outline" size="small" onClick={() => setKey(null)}>
          Sign out
        </Button>
      </header>
      <main>
        {place.at === "queue" && <QueuePage />}
        {place.at === "kept" && <KeptPage key={place.id} who={place.id ?? ""} />}
        {place.at === "log" && <LogPage />}
        {place.at === "ai" && <AiPage />}
        {place.at === "scores" && <ScoresPage whose={place.id} />}
        {place.at === "case" && <CasePage key={place.id} id={place.id} />}
        {place.at === "photo" && <PhotoPage key={place.id} id={place.id} />}
      </main>
    </div>
  )
}

type TabPlace = "queue" | "kept" | "log" | "ai" | "scores"
const Tab = ({ at, now, label }: { at: TabPlace; now: boolean; label: string }) => (
  <Button asChild size="small" variant="ghost" className={now ? "bg-muted" : ""}>
    <a href={addressOf({ at })} aria-current={now ? "page" : undefined}>
      {label}
    </a>
  </Button>
)
