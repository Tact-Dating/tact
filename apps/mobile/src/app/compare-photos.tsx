import { useAtomValue } from "@effect/atom-react"
import { Redirect } from "expo-router"
import { useState } from "react"
import { profileAtom } from "../api.ts"
import { canCompareAtom } from "../compare/atoms.ts"
import { ComparePhotos } from "../compare/ComparePhotos.tsx"
import { useLoaded } from "../useLoaded.ts"
import { useWayBack } from "../useWayBack.ts"

/** Compares the own photos with the own face. What it found stands where they are. */
export default function ComparePhotosRoute() {
  const { value: profile } = useLoaded(profileAtom)
  const leave = useWayBack("/edit/photos")
  const canCompare = useAtomValue(canCompareAtom)
  // At the end there may be nothing left to compare.
  const [began, setBegan] = useState(false)
  if (canCompare && !began) setBegan(true)
  if (profile === undefined) return null
  if (!canCompare && !began) return <Redirect href="/edit/photos" />
  return <ComparePhotos onLeave={leave} />
}
