import { RegistryContext, useAtom, useAtomMount, useAtomSet } from "@effect/atom-react"
import { REMINDER } from "@tact/api"
import type { NotificationResponse } from "expo-notifications"
import { useRouter } from "expo-router"
import { useCallback, useContext, useEffect } from "react"
import { Platform } from "react-native"
import { notifyAtom, TactApi } from "../api.ts"
import { notice } from "../errors/notice.ts"
import { inboxAtom } from "../inbox/atoms.ts"
import { nextDate } from "../inbox/news.ts"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { useOnReturn } from "../useOnReturn.ts"
import { nameChannel, permissionAtom, phone, readPermission } from "./phone.ts"

const warn = (error: unknown) => notice("No notifications", error)

/** iPhones and Android keep what our server sent with the line in different places. */
const isReminder = ({ notification }: NotificationResponse) => {
  const { content, trigger } = notification.request
  const sent = trigger !== null && "payload" in trigger ? trigger.payload : content.data
  return sent?.about === REMINDER
}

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
  const registry = useContext(RegistryContext)
  useEffect(() => {
    if (phone === null) return
    const { clearLastNotificationResponse: forget } = phone
    const open = (response: NotificationResponse) => {
      forget()
      router.navigate("/chats")
      // The reminder doesn't say which chat it is about, see PushService.ts on the server.
      const id = isReminder(response) ? nextDate(registry.get(inboxAtom), Date.now()) : null
      if (id !== null) router.push({ pathname: "/chat/[id]", params: { id } })
    }
    // The tap that opened the app came before anyone listened.
    const last = phone.getLastNotificationResponse()
    if (last !== null) open(last)
    const subscription = phone.addNotificationResponseReceivedListener(open)
    return () => subscription.remove()
  }, [router, registry])
  return null
}
