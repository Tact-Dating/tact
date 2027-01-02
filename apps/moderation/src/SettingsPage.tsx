import { addressOf } from "./address.ts"
import { type Desk, SIGN_OUT } from "./api.ts"
import { Button } from "./ui/button.tsx"
import { Label, Line, Lines, Page, Text, Title, Top } from "./ui/parts.tsx"

/** What is set once, away from the work of every day. */
export function SettingsPage({ desk }: { desk: Desk }) {
  const { moderator, comparesAi, hasScores } = desk
  return (
    <Page className="pb-8">
      <div className="lg:hidden">
        <Top back={addressOf({ at: "todo" })} />
      </div>
      <Title className="text-[38px]">Settings</Title>
      {(comparesAi || hasScores) && (
        <section className="-mx-2 flex flex-col gap-3 rounded-md bg-mint p-4">
          <Label className="text-ink">Only on the test server</Label>
          <Lines aria-label="Tests">
            {comparesAi && (
              <Line
                href={addressOf({ at: "ai" })}
                title="How good is the AI?"
                sub="Look again at what it decided"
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
      <Lines aria-label="The app">
        <Line
          href={addressOf({ at: "errors" })}
          title="Errors in the app"
          sub="What went wrong on people’s phones"
        />
      </Lines>
      <Text>You are signed in as {moderator}.</Text>
      <Button asChild variant="link" className="self-start text-brick">
        <a href={SIGN_OUT}>Sign out</a>
      </Button>
    </Page>
  )
}
