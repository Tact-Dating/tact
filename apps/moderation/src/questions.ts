import { APPEAL_ANSWERED_WITHIN, type ReportReason, type UserId } from "@tact/api"
import type { KnownPerson, Queue, WaitingAppeal } from "@tact/api/moderation"
import { Duration } from "effect"
import type { Place } from "./address.ts"
import { clockTime, dayOf, untilDay, waitingFor } from "./words.ts"

/** Everything that waits for a moderator is a question that they can answer. */
export interface Question {
  readonly key: string
  readonly title: string
  readonly sub: string
  readonly urgent: boolean
  readonly to: Place
  /** Whose face stands next to it. Undefined for photos and old copies. */
  readonly about?: UserId
  readonly icon?: "photos" | "lock"
}

const HOUR = Duration.toMillis(Duration.hours(1))
const DAY = 24 * HOUR
/** A photo that is gone so soon can't wait. */
const SOON = 24 * HOUR

const questions: Record<ReportReason, (name: string) => string> = {
  under18: (name) => `Is ${name} under 18?`,
  threats: (name) => `Did ${name} threaten or insult someone?`,
  sexual: (name) => `Did ${name} send something sexual that nobody wanted?`,
  fake: (name) => `Is ${name} somebody else?`,
  money: (name) => `Does ${name} want money?`,
  other: (name) => `Did ${name} break a rule?`,
}
/** The gravest first. A case has one title, whatever it was reported for. */
const gravest = ["under18", "threats", "sexual", "money", "fake", "other"] as const

export const worstOf = (reasons: ReadonlyArray<ReportReason>): ReportReason =>
  gravest.find((each) => reasons.includes(each)) ?? "other"

export const caseTitle = (name: string, reasons: ReadonlyArray<ReportReason>) =>
  questions[worstOf(reasons)](name)
export const missedTitle = (name: string) => `Did ${name} miss a date?`
export const appealTitle = (name: string, measure: WaitingAppeal["measure"]) =>
  measure === "closed" ? `Should ${name} come back?` : `Were we wrong about ${name}?`

const answerBy = ({ since }: WaitingAppeal) => since + Duration.toMillis(APPEAL_ANSWERED_WITHIN)

const people = (count: number) => (count === 1 ? "1 person" : `${count} people`)

/** What the server knows about whoever is in a list. */
export const nameIn = (all: ReadonlyArray<KnownPerson>, id: UserId) =>
  all.find((each) => each.id === id)?.name || "this person"

export const questionsOf = (
  {
    queue,
    held,
    people: known,
  }: {
    readonly queue: Queue
    readonly held: {
      readonly chats: ReadonlyArray<unknown>
      readonly profiles: ReadonlyArray<unknown>
    }
    readonly people: ReadonlyArray<KnownPerson>
  },
  now: number,
): ReadonlyArray<Question> => {
  const nameOf = (id: UserId) => nameIn(known, id)
  const all: Array<Question> = []
  for (const { about, since } of queue.locked) {
    all.push({
      key: `locked ${about}`,
      title: `Do the police know about ${nameOf(about)}?`,
      sub: `Locked ${waitingFor(since, now)} ago. Report it today`,
      urgent: true,
      to: { at: "locked", id: about },
      icon: "lock",
    })
  }
  for (const { about, reports, reasons, since } of queue.cases) {
    all.push({
      key: `case ${about}`,
      title: caseTitle(nameOf(about), reasons),
      sub: `Reported by ${people(reports)}, ${waitingFor(since, now)} ago`,
      urgent: reasons.includes("under18"),
      to: { at: "case", id: about },
      about,
    })
  }
  const [photo] = photosInOrder(queue.photos)
  if (photo !== undefined) {
    const count = queue.photos.length
    const endsAt = photo.chat?.endsAt ?? null
    const isSoon = endsAt !== null && endsAt - now < SOON
    all.push({
      key: "photos",
      title: count === 1 ? "1 photo to look at" : `${count} photos to look at`,
      sub: isSoon
        ? `${count === 1 ? "It" : "One"} is gone at ${clockTime(endsAt)}, with its chat`
        : `Waiting for ${waitingFor(Math.min(...queue.photos.map(({ since }) => since)), now)}`,
      urgent: isSoon,
      to: { at: "photo", id: photo.id },
      icon: "photos",
    })
  }
  for (const { about, since } of queue.missed) {
    all.push({
      key: `missed ${about}`,
      title: missedTitle(nameOf(about)),
      sub: `Answered ${waitingFor(since, now)} ago`,
      urgent: false,
      to: { at: "missed", id: about },
      about,
    })
  }
  for (const appeal of queue.appeals) {
    const by = answerBy(appeal)
    all.push({
      key: `appeal ${appeal.decision}`,
      title: appealTitle(nameOf(appeal.about), appeal.measure),
      sub: `Wants another look. Answer by ${by - now < 6 * DAY ? untilDay(by) : dayOf(by)}`,
      urgent: by - now < 2 * DAY,
      to: { at: "appeal", id: appeal.about },
      about: appeal.about,
    })
  }
  const copies = held.chats.length + held.profiles.length
  if (copies > 0) {
    all.push({
      key: "held",
      title:
        copies === 1 ? "Is this old copy still needed?" : `Are ${copies} old copies still needed?`,
      sub: "Kept for more than 90 days",
      urgent: false,
      to: { at: "held" },
      icon: "lock",
    })
  }
  // Within the two groups they stay in the order above.
  return [...all.filter((each) => each.urgent), ...all.filter((each) => !each.urgent)]
}

/** The one whose chat ends first, and then the one that waits longest. */
export const photosInOrder = (photos: Queue["photos"]) =>
  photos.toSorted(
    (a, b) =>
      (a.chat?.endsAt ?? Number.POSITIVE_INFINITY) - (b.chat?.endsAt ?? Number.POSITIVE_INFINITY) ||
      a.since - b.since,
  )

/** The headline of the list. */
export const summaryOf = (all: ReadonlyArray<Question>) => {
  const urgent = all.filter((each) => each.urgent).length
  if (all.length === 0) return "Nothing to do"
  if (urgent > 0) return `${inWords(urgent)} can’t wait`
  return all.length === 1 ? "One thing to do" : `${inWords(all.length)} things to do`
}
const inWords = (count: number) =>
  ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"][count] ??
  String(count)
