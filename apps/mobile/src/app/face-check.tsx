import { useAtom } from "@effect/atom-react"
import { useRouter } from "expo-router"
import { FaceCheck } from "../face/FaceCheck.tsx"
import { sessionAtom } from "../session.ts"

/** The check, started from anywhere after sign-up. */
export default function FaceCheckRoute() {
  const router = useRouter()
  const [session, setSession] = useAtom(sessionAtom)
  if (session === null) return null
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/"))
  return (
    <FaceCheck
      standing={session.me.faceCheck}
      decision={session.me.decision}
      onAppealed={(me) => setSession({ ...session, me })}
      onLater={leave}
      onDone={(me) => {
        setSession({ ...session, me })
        leave()
      }}
    />
  )
}
