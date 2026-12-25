import * as SecureStore from "expo-secure-store"
import { Platform } from "react-native"

interface Storage {
  readonly read: (key: string) => string | null
  /** With `onlyHere` it is in no backup, and never gets to another phone. */
  readonly write: (key: string, value: string, options?: { readonly onlyHere: boolean }) => void
  readonly remove: (key: string) => void
}

const keychain: Storage = {
  read: (key) => {
    try {
      return SecureStore.getItem(key)
    } catch {
      // Android can lose the key to its own storage, for example after a restore.
      return null
    }
  },
  write: (key, value, options) =>
    SecureStore.setItem(
      key,
      value,
      options?.onlyHere
        ? { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }
        : undefined,
    ),
  remove: (key) => void SecureStore.deleteItemAsync(key).catch(() => undefined),
}

/** Browsers have no keychain. They are only for development, so this will do. */
const browser: Storage = {
  read: (key) => localStorage.getItem(key),
  write: (key, value) => localStorage.setItem(key, value),
  remove: (key) => localStorage.removeItem(key),
}

/** Small texts that stay on this phone. */
export const storage = Platform.OS === "web" ? browser : keychain
