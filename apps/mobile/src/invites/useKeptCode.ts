import { useAtomSet } from "@effect/atom-react"
import type { InviteCode, Me } from "@tact/api"
import { useEffect, useState } from "react"
import { INVITED_KEY, TactApi } from "../api.ts"
import { keepCode, keptCode } from "./keptCode.ts"
import { useLinkedCode } from "./linkedCode.ts"

/** In milliseconds. Until then the code waits on the phone. */
const AGAIN_AFTER = 5000

/**
 * Sends the kept code once the questions of sign-up are answered, while someone makes their
 * profile. Before that, the account can still turn out to be the second one of a person.
 */
export const useKeptCode = (me: Me) => {
  const use = useAtomSet(TactApi.mutation("UseInvite"), { mode: "promiseExit" })
  const [linked, setLinked] = useState<InviteCode | null>(null)
  useLinkedCode((code) => {
    keepCode(code)
    setLinked(code)
  })
  const isReady = me.next === null
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new code has to be sent too
  useEffect(() => {
    if (!isReady) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let isOver = false
    const send = async () => {
      const code = keptCode()
      if (code === null) return
      const exit = await use({ payload: { code }, reactivityKeys: [INVITED_KEY] })
      if (exit._tag === "Success") keepCode(null)
      else if (!isOver) timer = setTimeout(send, AGAIN_AFTER)
    }
    void send()
    return () => {
      isOver = true
      clearTimeout(timer)
    }
  }, [isReady, linked, use])
}
