import { useAtomSet } from "@effect/atom-react"
import type { Me } from "@tact/api"
import { useEffect, useRef } from "react"
import { INVITED_KEY, TactApi } from "../api.ts"
import { keepCode, keptCode } from "./keptCode.ts"

/** Sends the kept code after signing in. When that fails, the next step tries again. */
export const useKeptCode = (me: Me) => {
  const use = useAtomSet(TactApi.mutation("UseInvite"), { mode: "promiseExit" })
  const sending = useRef(false)
  // biome-ignore lint/correctness/useExhaustiveDependencies: `me` changes with every step
  useEffect(() => {
    const code = keptCode()
    if (code === null || sending.current) return
    sending.current = true
    void use({ payload: { code }, reactivityKeys: [INVITED_KEY] }).then((exit) => {
      sending.current = false
      if (exit._tag === "Success") keepCode(null)
    })
  }, [me, use])
}
