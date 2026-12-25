import type { ChatId } from "@tact/api"
import { storage } from "../storage.ts"

/** The chats in which someone doesn't want to hear about a date for now, or about one day. */
const KEY = "tact-no-date-yet"
/** Chats end, so only the last ones matter. */
const REMEMBERED = 30

const chats = () => (storage.read(KEY) ?? "").split(" ").filter(Boolean)

/** About a date at all, or about `day` that they seemed to agree on. */
const keyOf = (id: ChatId, day: Date | null) =>
  day === null ? id : `${id}/${day.getFullYear()}-${day.getMonth() + 1}-${day.getDate()}`

export const saidNotYet = (id: ChatId, day: Date | null = null) => chats().includes(keyOf(id, day))
export const sayNotYet = (id: ChatId, day: Date | null = null) => {
  const key = keyOf(id, day)
  storage.write(KEY, [...chats().filter((each) => each !== key), key].slice(-REMEMBERED).join(" "))
}
