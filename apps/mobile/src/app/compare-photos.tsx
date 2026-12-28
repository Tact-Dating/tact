import { useAtomValue } from "@effect/atom-react"
import { Redirect, useRouter } from "expo-router"
import { useState } from "react"
import { profileAtom } from "../api.ts"
import { canCompareAtom } from "../compare/atoms.ts"
import { ComparePhotos } from "../compare/ComparePhotos.tsx"
import { useLeave } from "../useLeave.ts"
import { useLoaded } from "../useLoaded.ts"

/** Compares the own photos with the own face, from the photos or from the settings. */
export default function ComparePhotosRoute() {
  const router = useRouter()
  const { value: profile } = useLoaded(profileAtom)
  const leave = useLeave("/settings")
  const canCompare = useAtomValue(canCompareAtom)
  // At the end there may be nothing left to compare.
  const [began, setBegan] = useState(false)
  if (canCompare && !began) setBegan(true)
  if (profile === undefined) return null
  if (!canCompare && !began) return <Redirect href="/settings" />
  return (
    <ComparePhotos
      profile={profile}
      onLeave={leave}
      // Back to the photos that are open already. A second copy of them would not know about a
      // photo on its way, and "back" would lead from one to the other.
      onPhotos={() => router.dismissTo("/edit/photos")}
    />
  )
}
