import { DateId, MessageId, UserId } from "@tact/api"
import { assert, describe, it } from "vitest"
import { emptyThread, type Thread } from "../src/chat/thread.ts"
import { agreedDay } from "../src/dates/agreed.ts"

const me = UserId.make("eu_user_a0000000-0000-4000-8000-000000000001")
const them = UserId.make("eu_user_a0000000-0000-4000-8000-000000000002")

/** A Wednesday at noon. */
const NOW = new Date(2027, 0, 6, 12).getTime()

/** They take turns, and this person begins. */
const talk = (...texts: ReadonlyArray<string>): Thread => ({
  ...emptyThread,
  phase: "open",
  me,
  status: {
    endsAt: NOW + 3_600_000,
    keptBy: [],
    paused: false,
    datesGoOn: false,
    noDates: [],
    waitsFor: null,
    date: null,
  },
  messages: texts.map((text, at) => ({
    id: MessageId.make(`00000000-0000-4000-8000-0000000000${String(at).padStart(2, "0")}`),
    seq: at + 1,
    from: at % 2 === 0 ? me : them,
    text,
    photo: null,
    clip: null,
    sentAt: NOW + at * 1000,
  })),
})
/** The day of January, or null. */
const day = (...texts: ReadonlyArray<string>) =>
  agreedDay(talk(...texts), NOW + 60_000)?.getDate() ?? null

describe("a day that two people agree on", () => {
  it("is found in all six languages, also without accents", () => {
    assert.strictEqual(
      day(
        "The Poniatowski, just before sunset. Saturday?",
        "Yes. Somewhere we can hear each other.",
      ),
      9,
    )
    assert.strictEqual(day("To może w sobotę?", "Tak!"), null, '"może" is a maybe')
    assert.strictEqual(day("Spotkamy się w sobotę?", "Jasne, chętnie"), 9)
    assert.strictEqual(day("Spotkamy sie w srode?", "ok"), 6)
    assert.strictEqual(day("Зустрінемось у п'ятницю?", "Так, залюбки"), 8)
    assert.strictEqual(day("Зустрінемось у пʼятницю?", "О, супер"), 8)
    assert.strictEqual(day("Встретимся в воскресенье?", "Да, давай"), 10)
    assert.strictEqual(day("Treffen wir uns am Donnerstag?", "Ja, gern!"), 7)
    assert.strictEqual(day("¿Quedamos el sabado?", "Sí, claro"), 9)
  })

  it("can be today, tomorrow or the day after", () => {
    assert.strictEqual(day("Coffee tonight?", "Sure"), 6)
    assert.strictEqual(day("Kawa jutro?", "Super"), 7)
    assert.strictEqual(day("Morgen Abend?", "Klar"), 7)
    assert.strictEqual(day("Übermorgen?", "Passt"), 8)
    assert.strictEqual(day("¿Pasado mañana?", "Vale"), 8)
    assert.strictEqual(day("¿El viernes por la mañana?", "Vale"), 8)
    assert.strictEqual(day("Guten Morgen! Gut geschlafen?", "Ja, danke"), null)
  })

  it("needs a question and a yes from the other one", () => {
    assert.strictEqual(day("Saturday is my favorite", "Yes, mine too"), null)
    assert.strictEqual(day("Saturday?", "Hm, what would we do?"), null)
    assert.strictEqual(day("Saturday?", "No, sorry"), null)
    assert.strictEqual(day("Saturday?", "Yes, but only if it doesn't rain"), null)
    assert.strictEqual(day("Saturday?"), null)
    assert.strictEqual(day("Did you go out last Saturday?", "Yes, it was fun"), null)
    assert.strictEqual(day("Do you work every Monday?", "Yes"), null)
  })

  it("is the one that both mean", () => {
    assert.strictEqual(day("Saturday or Sunday?", "Sure, Sunday"), 10)
    assert.strictEqual(day("Saturday or Sunday?", "Sure"), null)
    assert.strictEqual(day("Saturday?", "Great, Saturday it is"), 9)
    assert.strictEqual(day("Saturday?", "Great, Saturday it is", "See you there"), 9)
    assert.strictEqual(day("Saturday?", "Sure, or Sunday"), null)
    assert.strictEqual(day("Saturday?", "Yes!", "Thursday?", "Perfect"), 7)
  })

  it("stays while they go on, until one of them takes it back or it is over", () => {
    assert.strictEqual(day("Saturday?", "Yes!", "Where do you live?", "Near the river"), 9)
    assert.strictEqual(day("Saturday?", "Yes!", "Oh, sorry, I can't"), null)
    const old = talk("Saturday?", "Yes!")
    assert.isNull(agreedDay(old, new Date(2027, 0, 10, 8).getTime()))
  })

  it("asks nothing once there is a date", () => {
    const thread = talk("Saturday?", "Yes!")
    const date = {
      id: DateId.make("00000000-0000-4000-8000-000000000001"),
      startsAt: NOW,
      idea: null,
      place: "",
      askedBy: them,
      state: "asked",
      endedBy: null,
      after: 2,
      stillOnFrom: null,
      coming: [],
      spot: null,
      hereBy: [],
      waiting: null,
      howFrom: null,
      times: [],
      instead: false,
      bothLiked: false,
    } as const
    assert.isNotNull(agreedDay(thread, NOW))
    const status = thread.status && { ...thread.status, date }
    assert.isNull(agreedDay({ ...thread, status }, NOW))
  })
})
