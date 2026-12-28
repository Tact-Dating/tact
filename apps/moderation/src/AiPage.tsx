import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import type { AiComparison, AiOpinion, HowClose } from "@tact/api/moderation"
import { useEffect } from "react"
import { addressOf } from "./address.ts"
import { comparisonAtom } from "./api.ts"
import { File } from "./Files.tsx"
import { Loaded } from "./Loaded.tsx"
import { usePhotoTally } from "./photoTally.ts"
import { Button } from "./ui/button.tsx"
import { cn } from "./ui/cn.ts"
import { Heading, Page, Text, Title, Top } from "./ui/parts.tsx"
import { timeOf } from "./words.ts"

const verdicts: Record<AiOpinion["verdict"], string> = {
  shown: "Fine",
  blurred: "Blur it",
  refused: "Take down",
  checking: "Would ask you",
}

const kinds: ReadonlyArray<readonly [HowClose, string, string]> = [
  ["same", "Same as you", "bg-pine"],
  ["tooStrict", "Too strict", "bg-night"],
  ["unsure", "Would ask you", "bg-field"],
  ["tooMild", "Too mild", "bg-brick"],
]

/** How well the AI judges photos. Only a test server with an AI has it. */
export function AiPage() {
  const result = useAtomValue(comparisonAtom)
  const refresh = useAtomRefresh(comparisonAtom)
  const { forget } = usePhotoTally()
  // Whoever comes back here starts to count the photos anew.
  useEffect(forget, [forget])
  return (
    <Page className="pb-8">
      <Top back={addressOf({ at: "settings" })} />
      <Loaded result={result} onRetry={refresh}>
        {(its) =>
          its === null ? <Title>There is no AI on this server</Title> : <Results {...its} />
        }
      </Loaded>
    </Page>
  )
}

function Results({ counts: decided, toCompare, apart }: AiComparison) {
  const [next] = toCompare
  const all = Object.values(decided).reduce((sum, each) => sum + each, 0)
  const most = Math.max(...Object.values(decided), 1)
  return (
    <>
      <Title>
        {all === 0
          ? "Nothing to compare yet"
          : `The AI agrees with you on ${decided.same} of ${all}`}
      </Title>
      {all === 0 ? (
        <Text>
          The AI decides by itself. Look at the same photos without knowing what it said, and see
          here how often it was right.
        </Text>
      ) : (
        <dl className="flex flex-col gap-2">
          {kinds.map(([how, title, color]) => (
            <div key={how} className="flex items-center gap-3">
              <dt className="w-28 shrink-0 text-[15px]">{title}</dt>
              <span aria-hidden="true" className="flex h-5 flex-1">
                <span
                  className={cn("rounded-sm", color)}
                  style={{ width: `${(decided[how] / most) * 100}%` }}
                />
              </span>
              <dd className="w-8 text-right font-semibold">{decided[how]}</dd>
            </div>
          ))}
        </dl>
      )}
      <Text>
        Too mild is what matters: it showed something that you wouldn’t. Your answer counts from
        then on. Results go after 90 days.
      </Text>
      {next === undefined ? (
        <Text className="text-ink">You have looked at everything that it decided.</Text>
      ) : (
        <Button asChild className="self-start">
          <a href={addressOf({ at: "compare", id: next })}>
            {toCompare.length === 1 ? "Look at 1 photo" : `Look at ${toCompare.length} photos`}
          </a>
        </Button>
      )}
      {apart.length > 0 && <Heading className="mt-2">Where you differ</Heading>}
      <ul className="flex flex-col divide-y divide-line">
        {apart.map((each) => (
          <li key={each.id} className="flex flex-wrap items-center gap-4 py-4 first:pt-0">
            {each.path === null ? (
              <Text className="w-40">
                The {each.isVideo ? "video" : "photo"} is from a chat, or deleted.
              </Text>
            ) : (
              <File file={{ isVideo: each.isVideo, state: "shown", path: each.path }} />
            )}
            <div className="flex flex-col gap-0.5">
              <span>
                You: <strong>{verdicts[each.person]}</strong>
              </span>
              <span>
                AI: <strong>{verdicts[each.verdict]}</strong> ({each.said})
              </span>
              <Text className="text-sm">{timeOf(each.decidedAt)}</Text>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
