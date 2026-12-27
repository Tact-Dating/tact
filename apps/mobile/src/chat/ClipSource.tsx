import type { ClipKind } from "@tact/api"
import { isRunningInExpoGo } from "expo"
import type { ComponentType } from "react"
import { Platform } from "react-native"

/** "asked" means that the phone just asked for permission, and the finger is gone. */
export type ClipTrouble = "asked" | "notAllowed" | "broken"

/**
 * Records from when it appears. Disappearing before `onDone` throws the
 * recording away.
 */
export interface ClipSourceProps {
  /** Becomes true when it is enough. */
  readonly stop: boolean
  readonly facing: "front" | "back"
  /** Turns on the lamp next to the camera, if it has one. */
  readonly lamp?: boolean
  readonly onStarted: () => void
  /** From 0 to 1, about ten times a second. Only for a voice message. */
  readonly onLevel: (level: number) => void
  readonly onDone: (uri: string) => void
  readonly onTrouble: (trouble: ClipTrouble) => void
}

const isPhone = Platform.OS !== "web" && !isRunningInExpoGo()

// Browsers and Expo Go don't have the camera part. Loading it there would crash.
export const clipSources: Record<ClipKind, ComponentType<ClipSourceProps> | null> = {
  voice: isPhone
    ? require("./Microphone.tsx").Microphone
    : __DEV__ && Platform.OS === "web"
      ? require("../dev/TestClips.tsx").TestVoice
      : null,
  circle: isPhone
    ? require("./CircleCamera.tsx").CircleCamera
    : __DEV__ && Platform.OS === "web"
      ? require("../dev/TestClips.tsx").TestCircle
      : null,
}
