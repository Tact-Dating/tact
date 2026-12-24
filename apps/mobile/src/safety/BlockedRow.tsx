import { useRouter } from "expo-router"
import { blockedAtom } from "../api.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Row } from "../ui/Row.tsx"
import { useLoaded } from "../useLoaded.ts"

/** The line in the settings. */
export function BlockedRow() {
  const router = useRouter()
  const texts = useTexts()
  const { value: blocked, failed } = useLoaded(blockedAtom, { fresh: true })
  const count = blocked?.length ?? null
  const value = count === 0 ? texts.blocked.nobody : texts.blocked.count(count ?? 0)
  return (
    <Row
      title={texts.blocked.title}
      loading={count === null && !failed}
      value={count === null ? " " : value}
      onPress={() => router.push("/blocked")}
    />
  )
}
