import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import type { AppError } from "@tact/api"
import type { SeenError } from "@tact/api/moderation"
import { addressOf } from "./address.ts"
import { Moderation } from "./api.ts"
import { Loaded } from "./Loaded.tsx"
import { Button } from "./ui/button.tsx"
import { Heading, Page, Slip, Text, Title, Top } from "./ui/parts.tsx"
import { useNow } from "./useNow.ts"
import { dayName } from "./words.ts"

const errorsAtom = Moderation.query("ListAppErrors", undefined, { reactivityKeys: [] })

const phones: Readonly<Record<AppError["platform"], string>> = {
  ios: "iPhone, iOS",
  android: "Android",
  web: "Browser",
}

/** For whoever repairs the app. Nothing here says whose phone it was. */
export function ErrorsPage() {
  const result = useAtomValue(errorsAtom)
  const refresh = useAtomRefresh(errorsAtom)
  return (
    <Page className="pb-8">
      <Top back={addressOf({ at: "settings" })} />
      <div className="flex items-center justify-between gap-4">
        <Title>Errors in the app</Title>
        <Button variant="line" size="small" onClick={refresh}>
          Load again
        </Button>
      </div>
      <Text>
        Only from people who agreed to send them. Nobody can see whose phone it was. Each one is
        deleted after 90 days.
      </Text>
      <Loaded result={result} onRetry={refresh}>
        {(errors) =>
          errors.length === 0 ? (
            <Text>No errors.</Text>
          ) : (
            <ul className="flex flex-col gap-3">
              {errors.map((seen) => (
                <li key={seen.id}>
                  <Seen {...seen} />
                </li>
              ))}
            </ul>
          )
        }
      </Loaded>
    </Page>
  )
}

function Seen({ times, first, last, error }: SeenError) {
  const now = useNow()
  const days =
    first === last
      ? dayName(last, now)
      : `${dayName(last, now)}, for the first time ${dayName(first, now)}`
  const name = [error.kind, error.code].filter((each) => each !== null).join(", ")
  return (
    <Slip>
      <Heading>{error.what}</Heading>
      <p>{error.message === null ? name : `${name}: ${error.message}`}</p>
      <Text>
        {times === 1 ? "Once" : `${times} times`}. {days}.
      </Text>
      <Text>
        {phones[error.platform]} {error.system}. Tact {error.version}
        {error.build && `, commit ${error.build}`}.{error.screen && ` Screen: ${error.screen}`}
      </Text>
      {error.frames.length > 0 && (
        <details>
          <summary className="cursor-pointer text-soft">Where in the code</summary>
          <ol className="mt-2 flex flex-col font-mono text-[13px] break-all">
            {error.frames.map((frame, at) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the same call can stand there twice
              <li key={at}>{frame}</li>
            ))}
          </ol>
        </details>
      )}
    </Slip>
  )
}
