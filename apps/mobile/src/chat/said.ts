import type { ChatDate, ChatStatus } from "@tact/api"
import type { Said, Thread } from "./thread.ts"

/** The date as it will be once the server knows what they said. */
const dateAfter = (thread: Thread, { command }: Said): ChatDate | null => {
  const date = thread.status?.date ?? null
  const { me } = thread
  if (command._tag === "AskForDate") {
    if (me === null) return date
    const { _tag, insteadOf, ...plan } = command
    return {
      ...plan,
      askedBy: me,
      instead:
        insteadOf !== null || (date?.state === "asked" && date.askedBy === me && date.instead),
      state: "asked",
      endedBy: null,
      after: 0,
      stillOnFrom: null,
      coming: [],
      hereBy: [],
      waiting: null,
      howFrom: null,
      bothLiked: false,
    }
  }
  if (command._tag === "Keep" || date === null || date.id !== command.id) return date
  const after = thread.messages.at(-1)?.seq ?? 0
  switch (command._tag) {
    case "AnswerDate":
      return command.yes
        ? { ...date, state: "agreed", startsAt: command.startsAt ?? date.startsAt, after }
        : { ...date, state: "declined", endedBy: me, after }
    case "CancelDate":
      // One that nobody has answered is taken back, and then there is none.
      return date.state === "asked" ? null : { ...date, state: "cancelled", endedBy: me, after }
    case "ConfirmDate":
      return me === null ? date : { ...date, coming: [...date.coming, me] }
    case "ImHere":
      return me === null ? date : { ...date, hereBy: [...date.hereBy, me] }
    case "TheyDidNotCome":
      return { ...date, waiting: null }
    default:
      return date
  }
}

const keptBy = ({ me, status }: Thread, { command }: Said): ChatStatus["keptBy"] => {
  const kept = status?.keptBy ?? []
  if (command._tag !== "Keep" || me === null) return kept
  const others = kept.filter((id) => id !== me)
  return command.keep ? [...others, me] : others
}

/** Shows what was said without a connection as if it had arrived. */
export const withSaid = (thread: Thread): Thread => {
  let now = thread
  for (const said of thread.said) {
    const { status } = now
    if (!said.late || status === null) continue
    const { command } = said
    const date = dateAfter(now, said)
    const isOutcome = command._tag === "SayHowItWent" && command.id === date?.id
    now = {
      ...now,
      status: { ...status, date, keptBy: keptBy(now, said) },
      outcome: isOutcome ? command.outcome : now.outcome,
    }
  }
  return now
}

/** Something about the date, or the wish to keep the chat, has not reached the server. */
export const waitsAbout = ({ said }: Thread, what: "date" | "keep") =>
  said.some(({ command, late }) => late && (command._tag === "Keep") === (what === "keep"))
