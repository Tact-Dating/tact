import { type NativeModule, requireOptionalNativeModule } from "expo"

declare class ScreenGuardModule extends NativeModule<{
  onRecording: (event: { recorded: boolean }) => void
  /** Only iPhones tell. Android takes no screenshot of a hidden app at all. */
  onScreenshot: () => void
}> {
  /** Screenshots and recordings show nothing of the app. */
  hide(hide: boolean): Promise<void>
  isRecorded(): Promise<boolean>
}

/** Our own small native part, in modules/screen-guard. Null in browsers and in Expo Go. */
export const screenGuard = requireOptionalNativeModule<ScreenGuardModule>("ScreenGuard")

/**
 * Builds for trying things out can be photographed, because that is how people show us what is
 * wrong. The cover for recordings is there in every build.
 */
export const HIDES = !__DEV__ && process.env.EXPO_PUBLIC_TEST_TOOLS !== "yes"
