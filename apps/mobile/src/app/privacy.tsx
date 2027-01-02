import { useRouter } from "expo-router"
import { Legal } from "../legal/Legal.tsx"

export default function Privacy() {
  const router = useRouter()
  return <Legal which="privacy" onOther={() => router.push("/terms")} />
}
