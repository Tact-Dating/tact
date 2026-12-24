import { useAtomSet } from "@effect/atom-react"
import { TestButton } from "../ui/Button.tsx"
import type { Look } from "../ui/theme.ts"
import { TestApi } from "./TestApi.ts"

/** Development sends no real texts, so this reads the code from the server. */
export function FillInCode({
  ending,
  on,
  onCode,
}: {
  ending: string
  on: Look
  onCode: (code: string) => void
}) {
  const read = useAtomSet(TestApi.mutation("ReadTestText"), { mode: "promiseExit" })
  return (
    <TestButton
      label="Test: fill in the code"
      on={on}
      onPress={async () => {
        const exit = await read({ payload: { ending } })
        const text = exit._tag === "Success" ? exit.value : null
        onCode(/\d{6}/.exec(text ?? "")?.[0] ?? "")
      }}
    />
  )
}
