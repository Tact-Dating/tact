import { useAtom, useAtomMount, useAtomSet } from "@effect/atom-react"
import { useRouter } from "expo-router"
import { useCallback, useEffect } from "react"
import { Platform } from "react-native"
import { notifyAtom, TactApi } from "../api.ts"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { useOnReturn } from "../useOnReturn.ts"
import { nameChannel, permissionAtom, phone, readPermission } from "./phone.ts"

const warn = (error: unknown) => console.warn("No notifications", error)

/** Tells the server where this phone is, as long as the phone allows notifications. */
export function KeepNotified() {
  useAtomMount(notifyAtom)
  const [permission, setPermission] = useAtom(permissionAtom)
  const look = useCallback(() => {
    readPermission().then(setPermission, warn)
    // Whoever is back in the app has seen what they were about.
    phone?.dismissAllNotificationsAsync().catch(warn)
  }, [setPermission])
  useEffect(look, [look])
  useOnReturn(look)

  const language = useLanguage()
  const channel = useTexts().notifications.channel
  const save = useAtomSet(TactApi.mutation("SetPushAddress"))
  useEffect(() => {
    if (permission !== "allowed" || phone === null) return
    const send = ({ data }: { data: unknown }) => {
      const platform = Platform.OS === "ios" ? "ios" : "android"
      if (typeof data === "string") {
        save({ payload: { address: { platform, token: data, language } } })
      }
    }
    nameChannel(channel).catch(warn)
    phone.getDevicePushTokenAsync().then(send, warn)
    const subscription = phone.addPushTokenListener(send)
    return () => subscription.remove()
  }, [permission, language, channel, save])

  const router = useRouter()
  useEffect(() => {
    if (phone === null) return
    const { clearLastNotificationResponse: forget } = phone
    const open = () => {
      forget()
      router.navigate("/chats")
    }
    // The tap that opened the app came before anyone listened.
    if (phone.getLastNotificationResponse() !== null) open()
    const subscription = phone.addNotificationResponseReceivedListener(open)
    return () => subscription.remove()
  }, [router])
  return null
}
