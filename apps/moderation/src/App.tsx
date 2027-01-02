import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import { AsyncResult } from "effect/reactivity"
import { useEffect } from "react"
import { AiPage } from "./AiPage.tsx"
import { addressOf, type Place, usePlace } from "./address.ts"
import { type Desk, isKeptOut, queueAtom, SIGN_OUT } from "./api.ts"
import { AboutPage } from "./CasePage.tsx"
import { DeletePage } from "./DeletePage.tsx"
import { DonePage } from "./DonePage.tsx"
import { ErrorsPage } from "./ErrorsPage.tsx"
import { FindPage } from "./FindPage.tsx"
import { HeldPage } from "./HeldPage.tsx"
import { KeptPage } from "./KeptPage.tsx"
import { Loaded } from "./Loaded.tsx"
import { LockedPage } from "./LockedPage.tsx"
import { DecidedPage } from "./Next.tsx"
import { PhotosDone, PhotosToCompare, WaitingPhotos } from "./PhotoPage.tsx"
import { questionsOf } from "./questions.ts"
import { ScoresPage } from "./ScoresPage.tsx"
import { SettingsPage } from "./SettingsPage.tsx"
import { QuestionList, TodoPage } from "./TodoPage.tsx"
import { Button } from "./ui/button.tsx"
import { cn } from "./ui/cn.ts"
import { Icon } from "./ui/icons.tsx"
import { DarkPage, Text, Title } from "./ui/parts.tsx"
import { useNow } from "./useNow.ts"

/** Shown to whoever got past Cloudflare Access, or found it missing. */
const KeptOut = () => (
  <DarkPage ground="pine">
    <Title className="mt-24 text-[42px]">Tact moderation</Title>
    <Text className="text-[17px] text-white">
      This page is only for our moderators, and this account isn’t one of them.
    </Text>
    <Button asChild variant="butter" className="mt-4 self-start">
      <a href={SIGN_OUT}>Use another account</a>
    </Button>
  </DarkPage>
)

const LOOK_AGAIN = 60_000

export function App() {
  const result = useAtomValue(queueAtom)
  const refresh = useAtomRefresh(queueAtom)
  useEffect(() => {
    const look = () => {
      if (!document.hidden) refresh()
    }
    const timer = setInterval(look, LOOK_AGAIN)
    document.addEventListener("visibilitychange", look)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", look)
    }
  }, [refresh])
  if (AsyncResult.isFailure(result) && isKeptOut(result.cause)) return <KeptOut />
  return (
    <Loaded result={result} onRetry={refresh}>
      {(desk) => <Shell desk={desk} isFresh={!result.waiting} />}
    </Loaded>
  )
}

function Shell({ desk, isFresh }: { desk: Desk; isFresh: boolean }) {
  const place = usePlace()
  const address = addressOf(place)
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new page begins at its top
  useEffect(() => {
    // Newer browsers answer with a promise, and an effect must not pass that on.
    scrollTo(0, 0)
  }, [address])
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[340px_minmax(0,1fr)]">
      <aside className="hidden bg-mint [view-transition-name:side] lg:block">
        <div className="sticky top-0 flex h-dvh flex-col gap-4 overflow-y-auto px-4 py-5">
          <nav aria-label="Main" className="flex">
            {[...tabs, ["settings", "Settings"] as const].map(([at, label]) => (
              <a
                key={at}
                href={addressOf({ at })}
                aria-current={tabOf(place) === at ? "page" : undefined}
                className="flex min-h-11 items-center px-2.5 text-[15px] font-semibold decoration-[3px] underline-offset-[6px] aria-[current]:underline"
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="px-2.5">
            <SideList desk={desk} current={address} />
          </div>
        </div>
      </aside>
      <main className="min-w-0">
        <Content place={place} desk={desk} isFresh={isFresh} />
      </main>
      {(place.at === "todo" || place.at === "find" || place.at === "done") && (
        <Tabs current={place.at} />
      )}
    </div>
  )
}

const SideList = ({ desk, current }: { desk: Desk; current: string }) => {
  const questions = questionsOf(desk, useNow())
  return questions.length === 0 ? (
    <Text>Nothing to do</Text>
  ) : (
    <QuestionList questions={questions} people={desk.people} current={current} />
  )
}

function Content({ place, desk, isFresh }: { place: Place; desk: Desk; isFresh: boolean }) {
  switch (place.at) {
    case "todo":
      return <TodoPage desk={desk} />
    case "find":
      return <FindPage />
    case "done":
      return <DonePage desk={desk} />
    case "settings":
      return <SettingsPage desk={desk} />
    case "ai":
      return <AiPage />
    case "errors":
      return <ErrorsPage />
    case "scores":
      return <ScoresPage whose={place.id} />
    case "delete":
      return <DeletePage step={place.step} />
    case "held":
      return <HeldPage desk={desk} />
    case "kept":
      return <KeptPage key={place.id} id={place.id} desk={desk} />
    case "photos":
      return <PhotosDone desk={desk} />
    case "photo":
      return <WaitingPhotos key={place.id} place={place} desk={desk} />
    case "compare":
      return <PhotosToCompare key={place.id} place={place} />
    case "locked":
      return <LockedPage id={place.id} desk={desk} />
    case "decided":
      return <DecidedPage id={place.id} desk={desk} isFresh={isFresh} />
    case "case":
    case "missed":
    case "appeal":
      return <AboutPage key={place.id} place={place} desk={desk} />
  }
}

const tabs = [
  ["todo", "To do"],
  ["find", "Find"],
  ["done", "Done"],
] as const

/** Which of the main places a page belongs to. */
const tabOf = ({ at }: Place) => {
  if (at === "find" || at === "kept" || at === "held" || at === "delete") return "find"
  if (at === "settings" || at === "errors" || at === "ai" || at === "compare" || at === "scores")
    return "settings"
  return at === "done" ? "done" : "todo"
}

const Tabs = ({ current }: { current: "todo" | "find" | "done" }) => (
  <nav
    aria-label="Main"
    className="tabs fixed inset-x-0 bottom-0 z-10 grid grid-cols-3 bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden"
  >
    {tabs.map(([at, label]) => (
      <a
        key={at}
        href={addressOf({ at })}
        aria-current={at === current ? "page" : undefined}
        className={cn(
          "flex min-h-18 flex-col items-center justify-center gap-1 border-t-[3px] border-transparent text-sm",
          at === current ? "border-pine font-semibold" : "text-soft",
        )}
      >
        <Icon name={at} />
        {label}
      </a>
    ))}
  </nav>
)
