import { useRouter } from "expo-router"
import { Legal } from "../legal/Legal.tsx"

export default function Terms() {
  const router = useRouter()
  return <Legal which="terms" onOther={() => router.push("/privacy")} />
}
