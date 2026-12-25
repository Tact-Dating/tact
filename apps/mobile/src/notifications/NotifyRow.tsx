import { useRouter } from "expo-router"
import { notifyAtom } from "../api.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Row } from "../ui/Row.tsx"
import { useLoaded } from "../useLoaded.ts"
import { usePermission } from "./usePermission.ts"

/** The line in the settings that opens the choice. */
export function NotifyRow() {
  const { notifications: texts } = useTexts()
  const router = useRouter()
  const { permission } = usePermission()
  const { value: notify, failed } = useLoaded(notifyAtom, { fresh: true })
  const value = () => {
    if (notify === undefined) return " "
    return permission === "allowed" || notify === "nothing" ? texts.now[notify] : texts.notYet
  }
  return (
    <Row
      title={texts.title}
      loading={(notify === undefined && !failed) || permission === null}
      value={value()}
      onPress={() => router.push("/notifications")}
    />
  )
}
