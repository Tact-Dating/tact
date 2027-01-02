import { useAtom } from "@effect/atom-react"
import { useCallback } from "react"
import { notice } from "../errors/notice.ts"
import { useTexts } from "../texts/useTexts.ts"
import { askPermission, permissionAtom } from "./phone.ts"

/** Whether the phone lets us notify, and how to open its own question about that. */
export const usePermission = () => {
  const texts = useTexts()
  const [permission, setPermission] = useAtom(permissionAtom)
  const channel = texts.notifications.channel
  const ask = useCallback(() => {
    askPermission(channel).then(setPermission, (error: unknown) =>
      notice("No question about notifications", error),
    )
  }, [channel, setPermission])
  return { permission, ask }
}
