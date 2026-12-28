import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import type { PhotoId } from "@tact/api"
import type { AiComparison, AiOpinion, HowClose, PersonVerdict } from "@tact/api/moderation"
import { AsyncResult } from "effect/reactivity"
import { addressOf } from "./address.ts"
import { COMPARISON, Moderation, queueAtom } from "./api.ts"
import { File } from "./Files.tsx"
import { Loaded } from "./Loaded.tsx"
import { Button } from "./ui/button.tsx"
import { Badge, Card, CardTitle } from "./ui/parts.tsx"
import { timeOf } from "./words.ts"

const comparisonAtom = Moderation.query("CompareAi", undefined, { reactivityKeys: [COMPARISON] })

const verdicts: Record<AiOpinion["verdict"], string> = {
  shown: "Show it",
  blurred: "Show it blurred",
  refused: "Refuse it",
  checking: "Not sure, ask a person",
}

const kinds: Record<HowClose, { readonly title: string; readonly text: string }> = {
  tooMild: { title: "Too mild", text: "The AI would have shown more than you do." },
  tooStrict: { title: "Too strict", text: "The AI would have blurred or refused more than you." },
  unsure: { title: "Not sure", text: "The AI would have asked a person." },
  same: { title: "The same", text: "The AI would have decided like you." },
}

/** After a decision: what the AI thought. */
export function AiSaid({
  about,
  ai,
  person,
}: {
  about: PhotoId
  ai: AiOpinion
  person: PersonVerdict
}) {
  const queue = useAtomValue(queueAtom)
  // The list may still be the one from before the decision.
  const next = AsyncResult.isSuccess(queue)
    ? queue.value.queue.photos.find(({ id }) => id !== about)
    : undefined
  return (
    <>
      <Sides said={ai.said} verdict={ai.verdict} person={person} />
      <div className="flex flex-wrap gap-2">
        {next !== undefined && (
          <Button asChild>
            <a href={addressOf({ at: "photo", id: next.id })}>Next one</a>
          </Button>
        )}
        <Button asChild variant="outline">
          <a href={addressOf({ at: "ai" })}>All results</a>
        </Button>
      </div>
    </>
  )
}

const Sides = ({ said, verdict, person }: AiOpinion & { person: PersonVerdict }) => (
  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
    <dt className="text-muted-foreground">Moderator</dt>
    <dd className="font-medium">{verdicts[person]}</dd>
    <dt className="text-muted-foreground">AI</dt>
    <dd className="font-medium">
      {verdicts[verdict]} <span className="font-normal text-muted-foreground">({said})</span>
    </dd>
  </dl>
)

/** How well the AI judges photos. Only a test server with an AI has it. */
export function AiPage() {
  const result = useAtomValue(comparisonAtom)
  const refresh = useAtomRefresh(comparisonAtom)
  return (
    <Loaded result={result} onRetry={refresh}>
      {(its) =>
        its === null ? (
          <p className="text-sm text-muted-foreground">There is no AI on this server.</p>
        ) : (
          <Results {...its} />
        )
      }
    </Loaded>
  )
}

function Results({ counts, apart }: AiComparison) {
  const { waiting, ...decided } = counts
  const all = Object.values(decided).reduce((sum, each) => sum + each, 0)
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardTitle>The AI compared with you</CardTitle>
        <p className="text-sm text-muted-foreground">
          Choose “Both, to compare” under “Waiting”, and add photos in the app.{" "}
          {waiting > 0 && `Waiting for a decision: ${waiting}. `}
          Results go after 90 days.
        </p>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(["same", "tooMild", "tooStrict", "unsure"] as const).map((how) => (
            <div key={how} className="flex flex-col gap-1 rounded-lg border border-border p-4">
              <dt className="text-sm font-medium">{kinds[how].title}</dt>
              <dd className="text-2xl font-semibold">
                {decided[how]}{" "}
                <span className="text-sm font-normal text-muted-foreground">of {all}</span>
              </dd>
              <dd className="text-sm text-muted-foreground">{kinds[how].text}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card>
        <CardTitle>Where you differ</CardTitle>
        {apart.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nowhere yet.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {apart.map((each) => (
              <li key={each.id} className="flex flex-wrap items-start gap-6 py-4 first:pt-0">
                {each.path === null ? (
                  <p className="flex h-24 w-40 items-center text-sm text-muted-foreground">
                    The {each.isVideo ? "video" : "photo"} is from a chat, or deleted.
                  </p>
                ) : (
                  <File file={{ isVideo: each.isVideo, state: "shown", path: each.path }} />
                )}
                <div className="flex flex-col items-start gap-3">
                  <Badge urgent={each.how === "tooMild"}>{kinds[each.how].title}</Badge>
                  <Sides {...each} />
                  <p className="text-sm text-muted-foreground">
                    {each.decidedBy}, {timeOf(each.decidedAt)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
