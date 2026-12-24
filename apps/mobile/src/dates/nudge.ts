import type { ChatId } from "@tact/api"
import { storage } from "../storage.ts"

/** The chats in which someone doesn't want to hear about a date for now. */
const KEY = "tact-no-date-yet"
/** Chats end, so only the last ones matter. */
const REMEMBERED = 30

const chats = () => (storage.read(KEY) ?? "").split(" ").filter(Boolean)

export const saidNotYet = (id: ChatId) => chats().includes(id)
export const sayNotYet = (id: ChatId) =>
  storage.write(KEY, [...chats().filter((each) => each !== id), id].slice(-REMEMBERED).join(" "))
