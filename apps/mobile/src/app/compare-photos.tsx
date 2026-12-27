import { useAtomValue } from "@effect/atom-react"
import { Redirect, useRouter } from "expo-router"
import { useRef } from "react"
import { profileAtom } from "../api.ts"
import { ComparePhotos } from "../compare/ComparePhotos.tsx"
import { canCompare } from "../compare/offer.ts"
import { sessionAtom } from "../session.ts"
import { useLoaded } from "../useLoaded.ts"

/** Compares the own photos with the own face, from the photos or from the settings. */
export default function ComparePhotosRoute() {
  const router = useRouter()
  const { value: profile } = useLoaded(profileAtom)
  const passed = useAtomValue(sessionAtom)?.me.faceCheck.state === "passed"
  // At the end there may be nothing left to compare.
  const began = useRef(false)
  if (profile === undefined) return null
  began.current ||= canCompare(profile, passed)
  if (!began.current) return <Redirect href="/settings" />
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/settings"))
  return (
    <ComparePhotos
      profile={profile}
      onLeave={leave}
      onPhotos={() => router.replace("/edit/photos")}
    />
  )
}
