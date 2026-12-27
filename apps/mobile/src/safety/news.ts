import type { Decision, MissedDate, ReportAnswer, SafetyNews } from "@tact/api"

/** One thing that a moderator decided or that Tact asks, on a screen of its own. */
export type NewsItem =
  | {
      readonly kind:
        | "warning"
        | "warningStays"
        | "missedWarning"
        | "missedPause"
        | "checkStays"
        | "wrong"
        | "photo"
        | "chatPhoto"
      readonly id: string
      readonly decision: Decision
    }
  | { readonly kind: "answer"; readonly id: string; readonly answer: ReportAnswer }
  | { readonly kind: "missed"; readonly id: string; readonly date: MissedDate }

type Decided = Extract<NewsItem, { readonly decision: Decision }>["kind"]

const kindOf = ({ measure, appeal }: Decision): Decided | null => {
  if (measure === "photo" || measure === "chatPhoto") return measure
  if (appeal === "reversed") return "wrong"
  // A closed account has its own screens, and so has the new face check.
  if (measure === "closed") return null
  if (measure === "noMessages") return "missedPause"
  if (measure === "missedDate") return appeal === "rejected" ? "warningStays" : "missedWarning"
  if (appeal === "rejected") return measure === "warning" ? "warningStays" : "checkStays"
  return measure === "warning" ? "warning" : null
}

/** Refused photos come last, because they lead to another part of the app. */
export const itemsOf = (
  { decisions, answers, missed }: SafetyNews,
  read: ReadonlySet<string>,
): ReadonlyArray<NewsItem> => {
  const own = decisions.flatMap((decision): ReadonlyArray<NewsItem> => {
    const kind = kindOf(decision)
    return kind === null ? [] : [{ kind, id: decision.id, decision }]
  })
  return [
    // What they say can lead to a warning, which then comes right after it.
    ...missed.map((date) => ({ kind: "missed", id: date.id, date }) as const),
    ...own.filter(({ kind }) => kind !== "photo"),
    ...answers.map((answer) => ({ kind: "answer", id: answer.id, answer }) as const),
    ...own.filter(({ kind }) => kind === "photo"),
  ].filter(({ id }) => !read.has(id))
}

/** A moderator wants a new face check, and they don't know it yet. */
export const newCheckIn = ({ decisions }: SafetyNews, read: ReadonlySet<string>) =>
  decisions.find(
    ({ id, measure, appeal }) => measure === "faceCheck" && appeal === "possible" && !read.has(id),
  )
