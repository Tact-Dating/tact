import type { MyProfile, ProfileChange } from "@tact/api"
import type { Progress } from "../ui/Screen.tsx"

/** What every step of the profile gets, in sign-up and when someone edits it later. */
export interface StepProps {
  readonly profile: MyProfile
  /** Only in sign-up. */
  readonly progress?: Progress | undefined
  readonly onBack?: (() => void) | undefined
  /**
   * Saves the change. In sign-up it then goes on to the next step, and says in words
   * what went wrong. Later, the step stays open and each change is saved on its own.
   */
  readonly onDone: (change: ProfileChange) => Promise<string | null>
  /** Later, when a change could not be saved: starts the step again with what is saved. */
  readonly onTakenBack?: (() => void) | undefined
}
