import type { ChatId } from "@tact/api"
import { AppState } from "react-native"

/** The chats on the screen. Another one can be connected only to send what was written. */
export const shown = new Set<ChatId>()

/** Whether someone sees this chat right now, so that what arrives there is read at once. */
export const isOnScreen = (id: ChatId) => shown.has(id) && AppState.currentState === "active"
