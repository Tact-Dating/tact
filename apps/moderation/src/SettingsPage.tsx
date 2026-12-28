import { useAtomSet } from "@effect/atom-react"
import type { WhoLooks } from "@tact/api/moderation"
import { addressOf } from "./address.ts"
import { type Desk, Moderation, QUEUE, SIGN_OUT } from "./api.ts"
import { Button } from "./ui/button.tsx"
import { cn } from "./ui/cn.ts"
import { Chip, Heading, Label, Line, Lines, Page, Problem, Text, Title, Top } from "./ui/parts.tsx"
import { useDecision } from "./useDecision.ts"

/** What is set once, away from the work of every day. */
export function SettingsPage({ desk }: { desk: Desk }) {
  const { moderator, whoLooks, hasScores } = desk
  return (
    <Page className="pb-8">
      <div className="lg:hidden">
        <Top back={addressOf({ at: "todo" })} />
      </div>
      <Title className="text-[38px]">Settings</Title>
      {(whoLooks !== null || hasScores) && (
        <section className="-mx-2 flex flex-col gap-3 rounded-md bg-mint p-4">
          <Label className="text-ink">Only on the test server</Label>
          {whoLooks !== null && <WhoLooksNow {...whoLooks} />}
          <Lines aria-label="Tests">
            {whoLooks?.hasAi && (
              <Line
                href={addressOf({ at: "ai" })}
                title="How good is the AI?"
                sub="Its answers next to yours"
              />
            )}
            {hasScores && (
              <Line
                href={addressOf({ at: "scores" })}
                title="Who comes first in the feed?"
                sub="The hidden scores"
              />
            )}
          </Lines>
        </section>
      )}
      <Text>You are signed in as {moderator}.</Text>
      <Button asChild variant="link" className="self-start text-brick">
        <a href={SIGN_OUT}>Sign out</a>
      </Button>
    </Page>
  )
}

const lookers: Record<WhoLooks, readonly [string, string]> = {
  nobody: ["Nobody", "Everyone sees them at once."],
  ai: ["The AI", "It decides the clear ones. What it isn’t sure about waits for you."],
  moderators: ["Me", "They wait for you. Nobody else sees them before that."],
  both: [
    "Both, to compare",
    "They wait for you. The AI says what it thinks, but decides nothing, and you see it only afterwards.",
  ],
}

function WhoLooksNow({ now, hasAi }: { now: WhoLooks; hasAi: boolean }) {
  const save = useAtomSet(Moderation.mutation("SetWhoLooks"), { mode: "promiseExit" })
  const { waiting, problem, decide } = useDecision()
  const choices = (["nobody", "ai", "moderators", "both"] as const).filter(
    (who) => hasAi || (who !== "ai" && who !== "both"),
  )
  return (
    <div className="flex flex-col gap-2.5">
      <Heading>Who looks at new photos?</Heading>
      <div className="grid grid-cols-2 gap-2">
        {choices.map((who) => (
          <Chip
            key={who}
            on={who === now}
            className={cn(who !== now && "bg-white")}
            disabled={waiting}
            onClick={() =>
              void decide(
                () => save({ payload: { who }, reactivityKeys: [QUEUE] }),
                () => {},
              )
            }
          >
            {lookers[who][0]}
          </Chip>
        ))}
      </div>
      <Text className="text-ink">{lookers[now][1]}</Text>
      <Problem text={problem} />
    </div>
  )
}
