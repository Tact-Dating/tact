import { useAtomSet } from "@effect/atom-react"
import { AccountClosed } from "@tact/api"
import { Cause } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useEffect } from "react"
import { askWhoIAmAtom } from "../session.ts"

/** Notices from an answer of the server that a moderator closed the account in the meantime. */
export const useNoticeClosed = (result: AsyncResult.AsyncResult<unknown, unknown>) => {
  const askWhoIAm = useAtomSet(askWhoIAmAtom)
  const isClosed =
    AsyncResult.isFailure(result) && Cause.squash(result.cause) instanceof AccountClosed
  useEffect(() => {
    if (isClosed) askWhoIAm((times) => times + 1)
  }, [isClosed, askWhoIAm])
}
