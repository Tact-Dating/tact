import type { ReportedPage, ReportReason, UserId } from "@tact/api"
import { useSendBehind } from "../offline/outbox.ts"

/**
 * Blocks or reports someone. They are gone from this phone at once, and the server hears of
 * it as soon as it can. If it refuses, they are back, and a note says so.
 */
export const useLeaving = () => {
  const send = useSendBehind()
  return {
    block: (id: UserId) => void send({ _tag: "Block", id }),
    report: (id: UserId, reason: ReportReason, note: string, page?: ReportedPage) =>
      void send({ _tag: "Report", id, reason, note, ...(page && { page }) }),
  }
}
