import { Schema } from "effect"
import { Language } from "./language.ts"

/** What a phone shows about a new message while the app is closed. Never the message itself. */
export const Notify = Schema.Literals(["onlyNew", "withName", "nothing"])
export type Notify = typeof Notify.Type

/** The address of one phone at Apple or Google. A new one replaces the last of this sign-in. */
export const PushAddress = Schema.Struct({
  platform: Schema.Literals(["ios", "android"]),
  token: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(4096)),
  language: Language,
})
export type PushAddress = typeof PushAddress.Type

/** The kind of notification, as Android lists it in the phone's settings. */
export const MESSAGES_CHANNEL = "messages"

/** What a reminder of a date tells the app under `about`, for when someone taps it. */
export const REMINDER = "reminder"

/** The line on the phone. The app shows the same one where people choose. */
export const messageLines: Record<
  Language,
  { readonly onlyNew: string; readonly withName: (name: string) => string }
> = {
  en: { onlyNew: "New message", withName: (name) => `New message from ${name}` },
  pl: { onlyNew: "Nowa wiadomość", withName: (name) => `Nowa wiadomość: ${name}` },
  uk: { onlyNew: "Нове повідомлення", withName: (name) => `Нове повідомлення: ${name}` },
  ru: { onlyNew: "Новое сообщение", withName: (name) => `Новое сообщение: ${name}` },
  de: { onlyNew: "Neue Nachricht", withName: (name) => `Neue Nachricht von ${name}` },
  es: { onlyNew: "Mensaje nuevo", withName: (name) => `Mensaje nuevo de ${name}` },
}
