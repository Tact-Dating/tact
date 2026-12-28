import { useAtom } from "@effect/atom-react"
import { FaceCheck } from "../face/FaceCheck.tsx"
import { sessionAtom } from "../session.ts"
import { useLeave } from "../useLeave.ts"

/** The check, started from anywhere after sign-up. */
export default function FaceCheckRoute() {
  const [session, setSession] = useAtom(sessionAtom)
  const leave = useLeave("/")
  if (session === null) return null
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
