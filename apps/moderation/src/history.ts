import type { LogEntry, WaitingDecision } from "@tact/api/moderation"
import { whys } from "./words.ts"

const caseDone: Record<string, (name: string) => string> = {
  nothing: (name) => `Found nothing wrong with ${name}`,
  warning: (name) => `Warned ${name}`,
  faceCheck: (name) => `Asked ${name} for a new face check`,
  closed: (name) => `Closed ${name}’s account`,
}
const photoDone: Record<string, string> = {
  shown: "Let everyone see",
  blurred: "Blurred",
  refused: "Took down",
}

const missedDone = (name: string, outcome: string) =>
  outcome === "nothing" ? `${name}’s missed date didn’t count` : `${name}’s missed date counted`

const appealDone = (name: string, outcome: string) =>
  outcome === "reversed"
    ? `Took back the decision about ${name}`
    : `Kept the decision about ${name}`

const caseWords = (name: string, outcome: string) =>
  caseDone[outcome]?.(name) ?? `Decided about ${name}`

/** What follows a missed date, for whoever reads the log. */
const missedSteps: Record<string, string> = {
  warning: "A warning",
  day: "No messages for 24 hours",
  week: "No messages for 7 days",
}

/** How the code went to whoever asked to delete their account. */
const sentBy: Record<string, string> = { phone: "to their phone", email: "to their mailbox" }

/** Something that the moderators' log says, as a sentence and what stands under it. */
export const deedOf = ({ did, outcome }: LogEntry, name: string): readonly [string, string] => {
  switch (did) {
    case "openedCase":
      return [`Opened ${name}’s case`, ""]
    case "openedPhoto":
      return [`Opened a photo or video of ${name}`, ""]
    case "decidedCase":
      return [caseWords(name, outcome), ""]
    case "decidedPhoto":
      return [`${photoDone[outcome] ?? "Decided about"} a photo or video of ${name}`, ""]
    case "decidedAppeal":
      return [appealDone(name, outcome), ""]
    case "decidedMissed":
      return [missedDone(name, outcome), missedSteps[outcome] ?? ""]
    case "searchedDecisions":
      return [`Found ${name}`, ""]
    case "wroteDownAppeal":
      return [`Wrote down an email from ${name}`, "An appeal"]
    case "tookBack":
      return [`Undid an answer about ${name}`, "Nobody had heard of it yet"]
    case "lockedMaterial":
      return [`Locked everything about ${name} for the police`, ""]
    case "unlockedMaterial":
      return [`Unlocked everything about ${name}`, "It was a mistake"]
    case "toldPolice":
      return [`Reported ${name} to the police`, ""]
    case "searchedCopies":
      return [`Looked for old chats of ${name}`, reasonOf(outcome)]
    case "openedChat":
      return [`Opened an old chat of ${name}`, reasonOf(outcome)]
    case "heldChat":
      return [`Kept an old chat of ${name}`, outcome]
    case "releasedChat":
      return [`Let go of an old chat of ${name}`, outcome]
    case "openedProfile":
      return [`Opened the deleted profile of ${name}`, reasonOf(outcome)]
    case "heldProfile":
      return [`Kept the deleted profile of ${name}`, outcome]
    case "releasedProfile":
      return [`Let go of the deleted profile of ${name}`, outcome]
    case "forgotPhoto":
      return [`Forgot what a photo of ${name} looked like`, "It can be added again"]
    case "sentDeletionCode":
      return [`Made a code to delete the account of ${name}`, `Sent ${sentBy[outcome] ?? ""}`]
    case "deletedAccount":
      return [
        `Deleted the account of ${name}`,
        `They asked by email. Code sent ${sentBy[outcome] ?? ""}`,
      ]
  }
}

/** The log keeps "order: 4 Ds 118". */
export const reasonOf = (outcome: string) => {
  const [, why, because] = /^(report|order|danger): (.*)$/s.exec(outcome) ?? []
  if (why === "report" || why === "order" || why === "danger") return `${whys[why]}. ${because}`
  return outcome
}

/** The same for what can still be taken back. */
export const decidedOf = ({ what, outcome }: WaitingDecision, name: string) =>
  what === "case"
    ? caseWords(name, outcome)
    : what === "missed"
      ? missedDone(name, outcome)
      : appealDone(name, outcome)

/** What a moderator reads right after deciding, and what follows for everyone. */
export const endingOf = (
  { what, outcome }: WaitingDecision,
  name: string,
): readonly [string, string] => {
  const someoneHears = "Whoever reported hears that we did something, but not what."
  if (what === "missed") {
    return outcome === "nothing"
      ? ["It doesn’t count", `Nothing happens to ${name}.`]
      : [
          `${name}’s missed date counts`,
          `${name} reads it when opening the app. What the other person told us is never passed on.`,
        ]
  }
  if (what === "appeal") {
    return outcome === "reversed"
      ? ["We take it back", "The app says sorry, and everything is as it was before."]
      : ["It stays as it was", `${name} reads your answer. That was the last look at it.`]
  }
  if (outcome === "nothing") {
    return [
      `${name} stays`,
      `${name} hears nothing about it. Whoever reported reads that we found nothing against the rules, and the two still don’t see each other.`,
    ]
  }
  return outcome === "closed"
    ? [`${name}’s account closes`, someoneHears]
    : [`${name} will read it`, someoneHears]
}
