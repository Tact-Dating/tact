import { useAtomSet, useAtomValue } from "@effect/atom-react"
import type { Login } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { diamondsAtom, TactApi } from "../api.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Sheet } from "../ui/Sheet.tsx"
import { useAsk } from "../useAsk.ts"
import { problemOf } from "./problems.ts"
import { useLeave } from "./useLeave.ts"

/** The one question before everything is gone. */
export function DeleteAccount({
  logins,
  onClose,
  onDeleted,
}: {
  logins: ReadonlyArray<Login>
  onClose: () => void
  onDeleted?: () => void
}) {
  const texts = useTexts()
  const { deleting } = texts
  const deleteAccount = useAtomSet(TactApi.mutation("DeleteAccount"), { mode: "promiseExit" })
  const leave = useLeave()
  const { waiting, problem, ask } = useAsk()
  const diamonds = useAtomValue(diamondsAtom)
  const hasDiamonds = AsyncResult.isSuccess(diamonds) && diamonds.value.balance > 0
  // Apple wants people to know this when we can't do it for them.
  const hasApple = logins.some((login) => login.kind === "apple")
  return (
    <Sheet
      danger
      title={deleting.question}
      text={[
        deleting.text,
        ...(hasDiamonds ? [deleting.diamonds] : []),
        ...(hasApple ? [deleting.apple] : []),
      ].join(" ")}
      action={deleting.action}
      keep={deleting.keep}
      waiting={waiting}
      problem={problem}
      onClose={onClose}
      onAction={() =>
        ask(async () => {
          const exit = await deleteAccount({ payload: undefined })
          if (exit._tag === "Success") {
            onClose()
            onDeleted?.()
            leave()
          }
          return problemOf(exit, texts)
        })
      }
    />
  )
}
