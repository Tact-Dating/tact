import { useAtomValue } from "@effect/atom-react"
import { AsyncResult } from "effect/reactivity"
import { useRouter } from "expo-router"
import { blockedAtom } from "../api.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Row } from "../ui/Row.tsx"

/** The line in the settings. */
export function BlockedRow() {
  const router = useRouter()
  const texts = useTexts()
  const result = useAtomValue(blockedAtom)
  const count = AsyncResult.isSuccess(result) ? result.value.length : null
  const value = count === 0 ? texts.blocked.nobody : texts.blocked.count(count ?? 0)
  return (
    <Row
      title={texts.blocked.title}
      value={count === null ? " " : value}
      onPress={() => router.push("/blocked")}
    />
  )
}
