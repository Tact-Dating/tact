import type { MyProfile } from "@tact/api"
import { useState } from "react"
import { storage } from "../storage.ts"
import { comparer } from "./comparer.ts"
import { toCompare } from "./toCompare.ts"

export const canCompare = (profile: MyProfile, passedFaceCheck: boolean) =>
  comparer !== null && passedFaceCheck && profile.matches !== null && toCompare(profile).length > 0

const KEY = "tact-compare-later"

/** Whoever said "not now" finds it in the settings. Only this phone knows that they said so. */
export const useOffer = () => {
  const [isOpen, setOpen] = useState(() => storage.read(KEY) === null)
  return {
    isOpen,
    close: () => {
      storage.write(KEY, "yes")
      setOpen(false)
    },
  }
}
