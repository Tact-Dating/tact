import { useAtom, useAtomSet } from "@effect/atom-react"
import { sessionAtom } from "../session.ts"
import { TestButton } from "../ui/Button.tsx"
import { TestApi } from "./TestApi.ts"

/** Stands in for a moderator who asks for a new face check. */
export function AskForCheck() {
  const [session, setSession] = useAtom(sessionAtom)
  const ask = useAtomSet(TestApi.mutation("AskMeForFaceCheck"), { mode: "promiseExit" })
  return (
    <TestButton
      label="Test: ask again"
      onPress={async () => {
        const exit = await ask({ payload: undefined })
        if (exit._tag === "Success" && session) setSession({ ...session, me: exit.value })
      }}
    />
  )
}
