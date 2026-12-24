import type { MyProfile, ProfileChange } from "@tact/api"
import type { Progress } from "../ui/Screen.tsx"

/** What every step of the profile gets, in sign-up and when someone edits it later. */
export interface StepProps {
  readonly profile: MyProfile
  /** Only in sign-up. */
  readonly progress?: Progress | undefined
  readonly onBack?: (() => void) | undefined
  /** Saves the change and goes on. Says in words what went wrong. */
  readonly onDone: (change: ProfileChange) => Promise<string | null>
}
