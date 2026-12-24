import Constants from "expo-constants"

/**
 * In development the server runs on the computer that also serves the app's
 * code, so a phone finds it at the same address.
 */
const developmentUrl = () => {
  const host = Constants.expoConfig?.hostUri?.split(":")[0] ?? "localhost"
  return `http://${host}:1337`
}

const configuredUrl = process.env.EXPO_PUBLIC_SERVER_URL

// A release without a server address must not quietly look for one on the phone.
if (!__DEV__ && !configuredUrl) throw new Error("EXPO_PUBLIC_SERVER_URL is not set")

export const SERVER_URL = configuredUrl ?? developmentUrl()
export const SOCKET_URL = SERVER_URL.replace(/^http/, "ws")
