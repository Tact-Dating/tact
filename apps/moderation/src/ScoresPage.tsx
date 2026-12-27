import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import type { UserId } from "@tact/api"
import type { RankedPerson, ScoredPerson, ScoreParts } from "@tact/api/moderation"
import { type ReactNode, useMemo } from "react"
import { addressOf } from "./address.ts"
import { Moderation } from "./api.ts"
import { Loaded } from "./Loaded.tsx"
import { Button } from "./ui/button.tsx"
import { Badge, Card, CardTitle } from "./ui/parts.tsx"
import { shortId } from "./words.ts"

const scoresAtom = Moderation.query("ListScores", undefined, { reactivityKeys: [] })

const parts: Readonly<Record<keyof ScoreParts, string>> = {
  answers: "Answers",
  dates: "Dates",
  badges: "Badges",
  photos: "Photos",
  video: "Video",
  line: "Bio",
  picks: "Picks",
  reports: "Reports",
  blocks: "Blocks",
  likes: "Likes everyone",
}
const partNames = Object.keys(parts) as ReadonlyArray<keyof ScoreParts>

const reasons: Readonly<Record<RankedPerson["why"], string>> = {
  new: "New here",
  likedThem: "Liked them",
  random: "By chance",
  best: "Best",
}

/** How the feed orders people, to try out the numbers. Only a test server has it. */
export const ScoresPage = ({ whose }: { whose: UserId | undefined }) =>
  whose === undefined ? <Everyone /> : <NextFor key={whose} whose={whose} />

function Everyone() {
  const result = useAtomValue(scoresAtom)
  const refresh = useAtomRefresh(scoresAtom)
  return (
    <Card>
      <Title text="Hidden scores" onRefresh={refresh} />
      <p className="text-sm text-muted-foreground">
        Worked out once a day, for everyone who was here in the last three days. Up to 10 points for
        the last visit come on top. Open someone to see who comes next in their feed.
      </p>
      <Loaded result={result} onRetry={refresh}>
        {(people) => (
          <Table
            empty="No scores yet. They come with the next hourly clean-up."
            heads={["Person", "Points", ...partNames.map((part) => parts[part]), "Waiting"]}
          >
            {people.map((person) => (
              <Scored key={person.id} person={person} />
            ))}
          </Table>
        )}
      </Loaded>
    </Card>
  )
}

const Scored = ({ person }: { person: ScoredPerson }) => (
  <tr>
    <Cell>
      <Name {...person} />
    </Cell>
    <Cell>
      <strong>{person.points}</strong>
    </Cell>
    {partNames.map((part) => (
      <Cell key={part}>{person.parts[part]}</Cell>
    ))}
    <Cell>{person.waiting === 0 ? 0 : -person.waiting}</Cell>
  </tr>
)

function NextFor({ whose }: { whose: UserId }) {
  const atom = useMemo(
    () => Moderation.query("ExplainFeed", { whose }, { reactivityKeys: [] }),
    [whose],
  )
  const result = useAtomValue(atom)
  const refresh = useAtomRefresh(atom)
  return (
    <Card>
      <a href={addressOf({ at: "scores" })} className="text-sm underline underline-offset-4">
        All scores
      </a>
      <Title text={`Next in the feed of ${shortId(whose)}`} onRefresh={refresh} />
      <p className="text-sm text-muted-foreground">
        The first ten would come now, shuffled, with new people on top. The place among the best is
        60% of the fit and 40% of the score, minus the likes that wait. Looking here adds nobody to
        the feed, and chance decides anew each time.
      </p>
      <Loaded result={result} onRetry={refresh}>
        {(people) => (
          <Table
            empty="Nobody else fits today."
            heads={["", "Person", "Why", "Fit", "Score", "Waiting", "Together"]}
          >
            {people.map((person, index) => (
              <tr key={person.id}>
                <Cell>{index + 1}</Cell>
                <Cell>
                  <Name {...person} />
                </Cell>
                <Cell>
                  <Badge>{person.wasSkipped ? "Skipped before" : reasons[person.why]}</Badge>
                </Cell>
                <Cell>{person.fit}</Cell>
                <Cell>{person.score}</Cell>
                <Cell>{person.waiting === 0 ? 0 : -person.waiting}</Cell>
                <Cell>{person.rank.toFixed(1)}</Cell>
              </tr>
            ))}
          </Table>
        )}
      </Loaded>
    </Card>
  )
}

const Title = ({ text, onRefresh }: { text: string; onRefresh: () => void }) => (
  <div className="flex items-center justify-between gap-4">
    <CardTitle>{text}</CardTitle>
    <Button variant="outline" size="small" onClick={onRefresh}>
      Load again
    </Button>
  </div>
)

const Name = ({ id, name }: { id: UserId; name: string }) => (
  <a href={addressOf({ at: "scores", id })} className="underline underline-offset-4">
    {name} {shortId(id)}
  </a>
)

const Table = ({
  heads,
  empty,
  children,
}: {
  heads: ReadonlyArray<string>
  empty: string
  children: ReadonlyArray<ReactNode>
}) =>
  children.length === 0 ? (
    <p className="text-sm text-muted-foreground">{empty}</p>
  ) : (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-muted-foreground">
          <tr>
            {heads.map((head) => (
              <th key={head} className="py-2 pr-4 font-medium whitespace-nowrap">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">{children}</tbody>
      </table>
    </div>
  )

const Cell = ({ children }: { children: ReactNode }) => (
  <td className="py-2 pr-4 whitespace-nowrap">{children}</td>
)
