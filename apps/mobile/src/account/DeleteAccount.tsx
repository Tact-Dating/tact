import { useAtomSet } from "@effect/atom-react"
import type { Login } from "@tact/api"
import { TactApi } from "../api.ts"
import { Sheet } from "../ui/Sheet.tsx"
import { useAsk } from "../useAsk.ts"
import { leavingTexts } from "./leavingTexts.ts"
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
  const texts = leavingTexts.deleting
  const deleteAccount = useAtomSet(TactApi.mutation("DeleteAccount"), { mode: "promiseExit" })
  const leave = useLeave()
  const { waiting, problem, ask } = useAsk()
  // Apple wants people to know this when we can't do it for them.
  const hasApple = logins.some((login) => login.kind === "apple")
  return (
    <Sheet
      danger
      title={texts.question}
      text={hasApple ? `${texts.text} ${texts.apple}` : texts.text}
      action={texts.action}
      keep={texts.keep}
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
          return problemOf(exit)
        })
      }
    />
  )
}
