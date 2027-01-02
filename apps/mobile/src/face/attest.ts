import { isRunningInExpoGo } from "expo"
import { Platform } from "react-native"
import type { Attest } from "./proveApp.ts"

// Only iPhones have it, and Expo Go doesn't. Loading it there would crash.
export const attest: Attest | null =
  Platform.OS !== "ios" || isRunningInExpoGo() ? null : require("@expo/app-integrity")
