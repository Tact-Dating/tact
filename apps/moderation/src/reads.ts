import {
  type DecisionRule,
  type Language,
  type Measure,
  PAUSES,
  type SpokenLanguage,
} from "@tact/api"
import type { MissedStep } from "@tact/api/moderation"
import { Duration } from "effect"
// The app's own texts, so that a moderator sees exactly what will stand on the phone.
import { untilText } from "../../mobile/src/chat/timeLeft.ts"
import { onDay } from "../../mobile/src/dates/days.ts"
import { languageNames, type Texts, textsOf } from "../../mobile/src/texts/languages.ts"

/** A screen of the app, in words. */
export interface Screen {
  readonly title: string
  readonly lines: ReadonlyArray<string>
  /** Which rule it was about, where the app says so. */
  readonly rule?: DecisionRule
  /** Whether the person can ask for another look there. */
  readonly canAsk: boolean
}

export type CaseMeasure = Extract<Measure, "warning" | "faceCheck" | "closed">

export const textsIn = (language: Language): Texts => textsOf[language]
export const nameOfLanguage = (language: Language) => languageNames[language]

const isOurs = (language: SpokenLanguage): language is Language => language in textsOf

/** Most people here speak Polish. Whoever doesn't gets English, or the first language we have. */
export const languageFor = (spoken: ReadonlyArray<SpokenLanguage>): Language => {
  const ours = spoken.filter(isOurs)
  return (["pl", "en"] as const).find((each) => ours.includes(each)) ?? ours[0] ?? "en"
}

export const afterCase = (measure: CaseMeasure, rule: DecisionRule, texts: Texts): Screen => {
  const { closed, face, safetyNews } = texts
  switch (measure) {
    case "closed":
      return {
        title: closed.title,
        lines: [closed.text, closed.again],
        rule,
        canAsk: true,
      }
    case "faceCheck":
      return { title: face.againTitle, lines: [face.againWhy], rule, canAsk: true }
    case "warning":
      return {
        title: safetyNews.warning.title,
        lines: [safetyNews.warning.text],
        rule,
        canAsk: true,
      }
  }
}

export const afterMissed = (
  step: MissedStep,
  startsAt: number,
  now: number,
  texts: Texts,
): Screen => {
  const { warning, pause } = texts.missed
  if (step === "warning") {
    return {
      title: warning.title,
      lines: [
        warning.text(onDay(startsAt, now, texts)),
        warning.cancel,
        warning.next,
        warning.byPerson,
      ],
      canAsk: true,
    }
  }
  const isSecond = step === "day"
  const until = now + Duration.toMillis(isSecond ? PAUSES.second : PAUSES.later)
  return {
    // The app counts from when they read it, so this is the earliest time.
    title: pause.title(untilText(until, now, texts)),
    lines: [isSecond ? pause.twice : pause.often, pause.chats],
    canAsk: true,
  }
}

/** The last answer, so nobody can ask again. */
export const afterAppeal = (measure: Measure, rule: DecisionRule, texts: Texts): Screen => {
  const { closed, safetyNews } = texts
  if (measure === "closed") {
    return { title: closed.finalTitle, lines: [closed.finalText, closed.gone], canAsk: false }
  }
  if (measure === "noMessages") {
    // How long the rest of the pause is depends on when they read it.
    const { title, chats } = texts.missed.pause
    return { title: title("…"), lines: [safetyNews.warningStays.text, chats], canAsk: false }
  }
  if (measure === "noDates") {
    const { title, stays } = texts.missed.noDates
    return { title: title("…"), lines: [safetyNews.warningStays.text, stays], canAsk: false }
  }
  const { title, text } = measure === "faceCheck" ? safetyNews.checkStays : safetyNews.warningStays
  return { title, lines: [text], rule, canAsk: false }
}
