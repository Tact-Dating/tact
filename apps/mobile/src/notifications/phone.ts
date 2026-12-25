import { MESSAGES_CHANNEL } from "@tact/api"
import { Atom } from "effect/reactivity"
import { isRunningInExpoGo } from "expo"
import type { NotificationPermissionsStatus } from "expo-notifications"
import { Platform } from "react-native"

/**
 * Apple allows notifications only with a paid membership, and Google needs a project
 * at Firebase. Without this in a build, the app doesn't offer what can't come.
 */
export const NOTIFIES = process.env.EXPO_PUBLIC_NOTIFICATIONS === "yes"

// Loading it already complains in Expo Go. Browsers only show how it looks.
export const phone: typeof import("expo-notifications") | null =
  NOTIFIES && Platform.OS !== "web" && !isRunningInExpoGo() ? require("expo-notifications") : null

/** Undecided as long as the phone would still ask. */
export type Permission = "undecided" | "allowed" | "denied"

/** Null until the phone has answered. */
export const permissionAtom = Atom.keepAlive(Atom.make<Permission | null>(null))

const toPermission = ({ granted, canAskAgain }: NotificationPermissionsStatus): Permission =>
  granted ? "allowed" : canAskAgain ? "undecided" : "denied"

export const readPermission = async (): Promise<Permission> =>
  phone === null ? "undecided" : toPermission(await phone.getPermissionsAsync())

/** `channel` is what Android calls these notifications in its settings. */
export const askPermission = async (channel: string): Promise<Permission> => {
  if (phone === null) return "allowed"
  await nameChannel(channel)
  const { requestPermissionsAsync: ask } = phone
  return toPermission(await ask({ ios: { allowAlert: true, allowSound: true, allowBadge: false } }))
}

/** Android asks nobody before there is one, and shows nothing without it. */
export const nameChannel = async (name: string) => {
  if (phone === null || Platform.OS !== "android") return
  await phone.setNotificationChannelAsync(MESSAGES_CHANNEL, {
    name,
    importance: phone.AndroidImportance.HIGH,
  })
}
